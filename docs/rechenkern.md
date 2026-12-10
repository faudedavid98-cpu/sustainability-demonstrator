# Rechenkern (AP5)

Stand: 2026-12-10. Code: [packages/core/](../packages/core/), Speichern: [db/tools/calculate.mjs](../db/tools/calculate.mjs), Schema: [0004_calculation_core.sql](../db/schema/0004_calculation_core.sql).

## Kurz erklärt

1. Der Kern bekommt alle Rohdaten eines Jahres als einfaches Objekt (`CalculationInput`) und rechnet daraus CO2e und Kosten. Er kennt keine Datenbank, keine Oberfläche und keine KI.
2. Gleiche Eingabe ergibt immer exakt das gleiche Ergebnis. Deshalb reicht es, Monatswerte zu speichern: Tages- oder Stundenwerte rechnet der Kern bei Bedarf identisch nach.
3. Zu jeder Zahl liefert `explainEmissions` / `explainCosts` einen Herleitungsbaum: Gesamt → Scope → Kategorie → Quelle → Zeile „Menge × Faktor × GWP“ mit Quelle, Version, Bezugsjahr, Datenqualität, Monatswerten und Hinweisen. Das ist die Grundlage für den Info-Button.
4. `renderExplanation` macht daraus Text auf Deutsch oder Englisch.

```
node db/tools/calculate.mjs <db-datei> <jahr|alle> [--approve <name> [--reason <text>]]
```

Komplette Demo von null:

```
node db/demo/generate.mjs
node db/tools/import-factors.mjs data/demo/musterwerk-metall.sqlite
node db/tools/seed-demo-adjustments.mjs data/demo/musterwerk-metall.sqlite
node db/tools/calculate.mjs data/demo/musterwerk-metall.sqlite alle --approve Demo
```

`calculate.mjs` legt fehlende Faktor-Zuordnungen an, rechnet und speichert einen Rechenlauf. Mit `--approve` wird er eingefroren; ein Jahr mit freigegebenem Lauf braucht für einen neuen Lauf `--reason`, der alte bleibt als „superseded“ sichtbar.

## Rechenregeln

| Thema | Regel |
| --- | --- |
| Jahr und Monat | Ortszeit Europe/Berlin; Daten in UTC. Werte über eine Jahresgrenze werden zeitanteilig geteilt (mit Hinweis). |
| Korrekturen | Nur aktuelle Rohdaten (`superseded_by IS NULL`). |
| Faktoren | Sätze laut `factor_sets_by_year`, erster Satz mit dem Code gewinnt. Gase einzeln × GWP AR6; CO2e-Werte der Quelle (z. B. DESNZ, AR5) unverändert mit Hinweis. Kältemittel-GWP aus den Bestandteilen. BAFA-Werte nie in der Bilanz. |
| Zuordnung | Standard aus `codes.json`: Familie passend zur Kategorie der Quelle, inklusive Vorkette (Scope 3 Kat. 3). |
| Unterzähler | Hauptzähler wird je Zeitraum nach Unterzählern plus Rest verteilt. Strom: Netzbezug je Stunde nach Anteil am Gesamtverbrauch (Netz + PV), also nichts doppelt. |
| Scope 2 | Standortbasiert (UBA) für Summen; marktbasiert zusätzlich: Lieferantenwert aus dem Vertrag, Herkunftsnachweise decken ihren Anteil, Rest und fehlende Werte mit Standortwert als gekennzeichneter Ersatz. |
| Flüge | Mit Höhenwirkung: CO2 × Faktor aus `aviation_rfi_multiplier` (Start 1,7 nach DESNZ), als eigene Zeile „RFI“ sichtbar. |
| Faktor-Anpassung | Eigener Datensatz (Wert, Grund, Beleg, Person, Freigabe), optional nur für einen Lieferanten. Original bleibt, nur neue Läufe nutzen sie, die Herleitung zeigt beides. |
| Kosten | Energie (Vertragspreis), Netzentgelt, Leistungspreis auf die Jahreshöchstlast, Brennstoffe, Einspeiseerlös (negativ), BEHG auf Verbrennungs-CO2e (im Szenario ab Gültigkeit ETS 2), interner CO2-Preis als Schattenkosten getrennt. Kosten folgen der Unterzähler-Verteilung. |
| Lücken | Fehlender Faktor oder Preis wird nie geschätzt, sondern als Hinweis (`issues`) ausgegeben. |

## Demo-Werk (Stand dieses PR, ohne ProBas-Faktoren)

| Jahr | Scope 1 | Scope 2 standort | Scope 2 markt | Scope 3 |
| --- | --- | --- | --- | --- |
| 2023 | 2.445 t | 3.182 t | 3.046 t | 41.195 t |
| 2024 | 2.565 t | 3.130 t | 3.130 t | 44.753 t |
| 2025 | 2.405 t | 3.006 t | 0 t | 44.332 t |
| 2026 | 1.983 t | 3.163 t | 0 t | 42.145 t |

Scope 3 ist von Stahl dominiert (DESNZ-Näherung, Primärstahl). Lacke und gefährliche Abfälle fehlen noch (O-10).

Mit der Demo-Anpassung für CO2-armen Stahl ([data/demo/factor-adjustments.json](../data/demo/factor-adjustments.json), einspielen mit `node db/tools/seed-demo-adjustments.mjs <db-datei>`) sinkt Scope 3 auf 37.687 t (2025) und 33.264 t (2026). Der Wert 0,7 t CO2e je t Elektrostahl ist eine Demo-Annahme, keine echte Lieferantenangabe.

## Noch nicht im Kern

- Szenarien, Zielpfad und Maßnahmen-Rechner: eigenes Modul `scenario.ts` (AP18), siehe [szenarien.md](szenarien.md).
- Energie-Kennzahlen für VS B3 bei Brennstoffen in Litern (Heizwerte fehlen als Quelle).
- Oberfläche der Faktor-Bibliothek: AP17.
