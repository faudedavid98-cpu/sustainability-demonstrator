# db

SQLite-Datenmodell des Demonstrators (AP3). Erklärung: [docs/datenmodell.md](../docs/datenmodell.md).

- `schema/` – Migrationen in fester Reihenfolge (`0001_init.sql`, `0002_reference_data.sql`, …). Eine Migration wird nach dem Merge nie mehr geändert, sondern durch eine neue ergänzt.
- `catalog/datapoints.json` – Berichtsdatenpunkte (VS B3, interne Kennzahlen, ESRS-Platzhalter) mit Rechenregel.
- `demo/` – Generator für die Demo-Datenbank des Musterwerks (AP6): `node db/demo/generate.mjs`, Erklärung in [docs/demo-daten.md](../docs/demo-daten.md).
- `tests/` – Prüfungen ohne Zusatzpakete: `node --test db/tests/*.test.mjs` (Node 22.5 oder neuer).
