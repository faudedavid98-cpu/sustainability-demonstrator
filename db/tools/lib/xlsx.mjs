// Minimal xlsx reader: returns one sheet as an array of rows (arrays of cell values).
// Enough for the DESNZ flat file (shared strings, inline strings, numbers). No formulas evaluated:
// the cached value <v> is used, which is what Excel shows.
import { readZip } from './zip.mjs';

const decode = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');

const textOf = (xml) => decode([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));

export function readSheet(buffer, sheetName) {
  const zip = readZip(buffer);
  const workbook = zip.read('xl/workbook.xml').toString('utf8');
  const sheet = [...workbook.matchAll(/<sheet\b[^>]*>/g)]
    .map((m) => m[0])
    .find((tag) => decode(/name="([^"]*)"/.exec(tag)[1]) === sheetName);
  if (!sheet) throw new Error(`xlsx: sheet not found: ${sheetName}`);
  const rid = /r:id="([^"]*)"/.exec(sheet)[1];
  const rels = zip.read('xl/_rels/workbook.xml.rels').toString('utf8');
  const relTag = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${rid}"`));
  const target = /Target="([^"]*)"/.exec(relTag)[1].replace(/^\//, '').replace(/^xl\//, '');

  const shared = zip.names().includes('xl/sharedStrings.xml')
    ? [...zip.read('xl/sharedStrings.xml').toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]))
    : [];

  const xml = zip.read(`xl/${target}`).toString('utf8');
  const rows = [];
  for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const body = cm[2] ?? '';
      const col = columnIndex(/r="([A-Z]+)\d+"/.exec(attrs)[1]);
      const type = /t="([^"]*)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
      let value = null;
      if (type === 's') value = shared[Number(v)];
      else if (type === 'inlineStr') value = textOf(body);
      else if (type === 'str' || type === 'e') value = v === undefined ? null : decode(v);
      else if (type === 'b') value = v === '1';
      else if (v !== undefined) value = Number(v);
      row[col] = value;
    }
    rows.push(Array.from(row, (x) => (x === undefined ? null : x)));
  }
  return rows;
}

function columnIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
