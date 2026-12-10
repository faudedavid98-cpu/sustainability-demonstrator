// Inserts the demo factor adjustments (data/demo/factor-adjustments.json) as
// approved adjustments into a demo database. Skips entries that already exist.
//
//   node db/tools/seed-demo-adjustments.mjs <db-file>

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const file = new URL('../../data/demo/factor-adjustments.json', import.meta.url);

export function seedDemoAdjustments(db, at = '2026-12-10T00:00:00Z') {
  const { adjustments } = JSON.parse(readFileSync(file, 'utf8'));
  const exists = db.prepare(`SELECT 1 FROM factor_adjustment WHERE factor_code = ? AND supplier_ref IS ? AND valid_from_year = ? AND value = ?`);
  const ins = db.prepare(`INSERT INTO factor_adjustment (factor_code, boundary, supplier_ref, valid_from_year, valid_to_year, gas, value,
      per_unit_code, reason, evidence, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const approve = db.prepare(`UPDATE factor_adjustment SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ?`);
  let added = 0;
  for (const a of adjustments) {
    if (exists.get(a.factor_code, a.supplier_ref ?? null, a.valid_from_year, a.value)) continue;
    const { lastInsertRowid } = ins.run(a.factor_code, a.boundary, a.supplier_ref ?? null, a.valid_from_year, a.valid_to_year ?? null,
      a.gas ?? 'CO2e', a.value, a.per_unit_code, a.reason, a.evidence ?? null, a.created_by, at);
    approve.run(a.approved_by, at, lastInsertRowid);
    added++;
  }
  return added;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dbFile = process.argv[2];
  if (!dbFile) {
    console.error('Aufruf: node db/tools/seed-demo-adjustments.mjs <db-datei>');
    process.exit(2);
  }
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA foreign_keys = ON');
  console.log(`${seedDemoAdjustments(db)} Demo-Anpassungen angelegt`);
}
