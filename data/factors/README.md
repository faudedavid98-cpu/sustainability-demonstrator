# data/factors

Versionierte Emissionsfaktoren mit Quellenangabe (AP4). Erklärung: [docs/faktor-bibliothek.md](../../docs/faktor-bibliothek.md).

- `raw/` – Originaldateien der Herausgeber, unverändert (Prüfsumme im Rezept)
- `recipes/` – je Veröffentlichung: Version, Datum, Lizenz, Datei, Prüfsumme
- `mappings/` – Zeile der Quelle → unser Faktor-Code
- `codes.json` – stabile Faktor-Codes mit Einheit, Systemgrenze, Kategorie
- `sets/` – erzeugte Faktor-Sätze, die importiert werden (nicht von Hand ändern)
