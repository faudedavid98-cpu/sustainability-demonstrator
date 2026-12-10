// Imports curated factor sets (data/factors/sets/*.json) into a company database.
//
//   node db/tools/import-factors.mjs <db-file> [set.json ...]   import all sets (or the ones given)
//   node db/tools/import-factors.mjs <db-file> --init           create a new database from db/schema first
//
// Rules (see docs/faktor-bibliothek.md):
//   * a set version is imported once; the same file again is a no-op
//   * a changed file under an existing version is refused: publish it as a new version
//   * a factor code keeps unit, activity type and boundary across all versions
//   * everything of one set is written in one transaction
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const repo = new URL('../../', import.meta.url);
const setsDir = new URL('data/factors/sets/', repo);
const schemaDir = new URL('db/schema/', repo);

export function applySchema(db) {
  for (const f of readdirSync(schemaDir).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort()) {
    db.exec(readFileSync(new URL(f, schemaDir), 'utf8'));
  }
}

export function listSetFiles() {
  return readdirSync(setsDir).filter((f) => f.endsWith('.json')).sort().map((f) => new URL(f, setsDir));
}

export function importSet(db, text) {
  const set = JSON.parse(text);
  const checksum = createHash('sha256').update(text).digest('hex');
  const existing = db.prepare('SELECT id, checksum FROM factor_set WHERE publisher = ? AND version = ?').get(set.publisher, set.version);
  if (existing) {
    if (existing.checksum === checksum) return { status: 'unchanged', id: existing.id };
    throw new Error(`${set.publisher} ${set.version} ist bereits importiert und eingefroren; geänderte Werte brauchen eine neue Version`);
  }
  if (set.factor_count !== set.factors.length) throw new Error(`${set.publisher} ${set.version}: factor_count stimmt nicht`);

  const units = new Set(db.prepare('SELECT code FROM unit').all().map((r) => r.code));
  const earlier = db.prepare(`SELECT DISTINCT activity_type, per_unit_code, boundary FROM emission_factor WHERE code = ?`);
  for (const f of set.factors) {
    if (!units.has(f.per_unit_code)) throw new Error(`${f.code}: Einheit ${f.per_unit_code} fehlt in der Tabelle unit`);
    for (const e of earlier.all(f.code)) {
      if (e.activity_type !== f.activity_type || e.per_unit_code !== f.per_unit_code || e.boundary !== f.boundary) {
        throw new Error(`${f.code}: Bedeutung weicht von früheren Versionen ab (${e.activity_type}/${e.per_unit_code}/${e.boundary})`);
      }
    }
  }

  db.exec('BEGIN');
  try {
    const { lastInsertRowid: setId } = db.prepare(`
      INSERT INTO factor_set (publisher, title, version, published_on, url, license, checksum,
                              source_file, source_sha256, reference_year, region, purpose)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      set.publisher, set.title, set.version, set.published_on ?? null, set.url ?? null, set.license ?? null, checksum,
      set.raw_file ?? null, set.raw_sha256 ?? null, set.reference_year ?? null, set.region ?? null, set.purpose ?? 'inventory');
    const ins = db.prepare(`
      INSERT INTO emission_factor (factor_set_id, code, activity_type, region, valid_year, gas, gas_detail, value,
                                   per_unit_code, boundary, scope2_method, gwp_basis, source_ref, note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const f of set.factors) {
      ins.run(setId, f.code, f.activity_type, f.region, f.valid_year, f.gas, f.gas_detail, f.value,
        f.per_unit_code, f.boundary, f.scope2_method, f.gwp_basis, f.source_ref, f.note);
    }
    db.exec('COMMIT');
    return { status: 'imported', id: Number(setId), factors: set.factors.length };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dbFile, ...rest] = process.argv.slice(2);
  if (!dbFile) {
    console.error('Aufruf: node db/tools/import-factors.mjs <db-datei> [--init] [set.json ...]');
    process.exit(2);
  }
  const init = rest.includes('--init');
  if (init && existsSync(dbFile)) {
    console.error(`${dbFile} existiert schon; --init nur für eine neue Datei`);
    process.exit(2);
  }
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA foreign_keys = ON');
  if (init) applySchema(db);
  const files = rest.filter((a) => a !== '--init');
  for (const file of files.length ? files : listSetFiles()) {
    const r = importSet(db, readFileSync(file, 'utf8'));
    console.log(`${r.status.padEnd(9)} ${String(file).split('/').pop()}${r.factors ? ` (${r.factors} Faktoren)` : ''}`);
  }
  db.close();
}
