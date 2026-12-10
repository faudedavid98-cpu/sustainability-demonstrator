# @sustainability/core

Rechenkern des Demonstrators: deterministische CO2e- und Kostenberechnung mit Herleitung für den Info-Button. Beschreibung der Regeln: [docs/rechenkern.md](../../docs/rechenkern.md).

Regeln:

- Keine Abhängigkeit zu React, Three.js, Tauri oder einer Datenbank. Der Kern läuft in der App, in Tests und in Node-Werkzeugen (`db/tools/calculate.mjs`).
- Nur reine, deterministische Funktionen: gleiche Eingabe, gleiches Ergebnis.
- Die KI rechnet nie; fehlende Faktoren oder Preise werden gemeldet, nicht geschätzt.
- Jede Rechenfunktion hat Tests (`*.test.ts`).
- Importe mit `.ts`-Endung, nur löschbare TypeScript-Syntax, damit Node die Dateien direkt ausführen kann.

| Datei | Inhalt |
| --- | --- |
| `model.ts` | Ein- und Ausgabetypen |
| `engine.ts` | `calculateYear`: Emissionen und Kosten eines Jahres |
| `factors.ts`, `gwp.ts` | Faktor-Auflösung mit Anpassungen, Treibhauspotenziale |
| `assignments.ts` | Standard-Zuordnung Datenstrom → Faktor-Code |
| `explain.ts`, `render.ts` | Herleitungsbaum und Text DE/EN |
| `time.ts`, `units.ts` | Ortszeit-Kalender, Einheiten |
