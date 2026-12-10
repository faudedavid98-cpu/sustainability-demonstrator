# Dashboard und Drilldown (AP9)

Stand: 2026-12-10. Code: [app/src/](../app/src/), Grundlage: [ux-design.md](ux-design.md), Rechenkern: [rechenkern.md](rechenkern.md), Szenarien: [szenarien.md](szenarien.md).

## Kurz erklärt

1. **Übersicht:** Das 3D-Werk füllt den Bildschirm. An den Anlagen und am Szenenrand (Lieferwege) stehen Werte. Unten: Gesamt und Scope 1/2/3, jede Zahl mit Info-Button.
2. **Drilldown überall:** Jede Zahl ist antippbar. Gesamt → Scope → Kategorie → Quelle → Rechenweg (Menge × Faktor = Ergebnis). Eine Anlage im Werk zeigt alle ihre Anteile, z. B. Härteofen = Scope 1 (Verbrennung) + Scope 3 Kat. 3 (Vorkette Erdgas).
3. **Info-Button an jeder Summe:** öffnet den Rechenweg aus dem Rechenkern: Teilsummen mit Anteil, Menge mit Datenqualität, Faktor mit Quelle und Version, Hinweise (z. B. fehlende Faktoren). Im Präsentationsmodus zusätzlich Treibhausgase und GWP.
4. **Umschalter:** Jahr 2023–2026, CO2e oder Euro, Deutsch oder Englisch. Ein Wechsel lässt die Ebene stehen, nur die Zahlen zählen um (600 ms).
5. **Euro:** Hauptwert sind echte Kosten, darunter der interne CO2-Preis als Schattenwert (Entscheidung 2026-12-10).
6. **Präsentationsmodus:** dreimal schnell unten rechts tippen. Dann: Scope 2 standort- oder marktbasiert, Seite „Szenarien“ mit Zielpfad bis 2030, Maßnahmen an/aus, Regler CO2-Preis und Strommix. Jede Änderung rechnet den Kern neu (rund 3 ms).
7. **Leerlauf:** Im Besuchermodus nach 90 s zurück zur Übersicht, Jahr 2026, CO2e, Deutsch. Der Präsentationsmodus bleibt stehen.

## Daten

Die App liest einen Schnappschuss der Demo-Datenbank: [app/src/data/demo-data.json](../app/src/data/demo-data.json). Er enthält je Jahr die Eingabe und das Ergebnis des Rechenkerns (Monatswerte) sowie alles für die Szenarien. Die KI rechnet nichts; alle Zahlen kommen aus `packages/core`.

Nach einer Änderung an Demo-Daten, Faktoren oder Rechenkern neu erzeugen:

```
node db/demo/generate.mjs
node db/tools/import-factors.mjs data/demo/musterwerk-metall.sqlite
node db/tools/seed-demo-adjustments.mjs data/demo/musterwerk-metall.sqlite
node db/tools/calculate.mjs data/demo/musterwerk-metall.sqlite alle --approve Demo
npm run export:app-data
```

`db/tests/export-app-data.test.mjs` prüft, dass der Schnappschuss zur Datenbank passt und dass die Szenarien darauf genauso rechnen wie auf der vollen Datenbank.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `app/src/model/drill.ts` | Drilldown-Baum je Jahr und Scope-2-Methode aus der Herleitung des Kerns, mit CO2e, echten Kosten und Schattenwert je Knoten |
| `app/src/model/sceneAssets.ts` | Welche Quellen zu welchem 3D-Objekt gehören und welche Werte auf welcher Ebene im Werk stehen |
| `app/src/ui/SceneLabels.tsx`, `scene/LabelProjector.tsx` | Werte an den Anlagen; sie folgen der Kamera und weichen sich gegenseitig aus |
| `app/src/ui/DrillPanel.tsx` | Panel rechts: Wert, Anteil, Teilsummen, Rechenweg, Verlauf, Maßnahmen |
| `app/src/ui/InfoSheet.tsx` | Inhalt hinter jedem Info-Button |
| `app/src/scenario/` | Szenarien-Seite und Aufruf des Szenario-Rechners |

## Offen für AP10

Kamerafahrt zur angetippten Anlage, Hervorhebung im 3D-Werk, fließende Punkte auf den Lieferwegen, Ruhezustand mit Kamerafahrt. Werte von Objekten hinter dem Panel sind heute verdeckt, bis die Kamera mitfährt.

## Korrekturen nach dem Rundgang (2026-12-10)

- Euro ohne Kostendaten: statt "0 €" steht "keine Kostendaten" (Kostenzustand je Knoten: `costState` in `app/src/model/drill.ts`), bei Vorkette Energie "in Scope 1 und 2 enthalten".
- Maßnahmen, die Emissionen erhöhen, stehen mit Plus und Hinweis; die Zielkurve erklärt den Anstieg. Ökostrom zeigt standortbasiert den Hinweis "wirkt nur marktbasiert".
- Gesamt nennt die Positionen ohne freien Faktor (O-10).
- Ruhezustand: wichtigste Orte bleiben beschriftet, t CO₂e und Euro im Wechsel (`LABEL_SETS.attract`).
- Beschriftungen ohne Platz nach oben hängen unter dem Punkt; Kopf- und Präsentationsleiste werden ausgespart (`LabelProjector`).
