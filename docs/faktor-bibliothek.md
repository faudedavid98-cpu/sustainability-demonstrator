# Faktor-Bibliothek (AP4)

Stand: 2026-12-10. Anzeige und Anpassung in der App: [faktor-bibliothek-app.md](faktor-bibliothek-app.md). Daten: [data/factors/](../data/factors/), Werkzeuge: [db/tools/](../db/tools/), Prüfungen: [db/tests/factors.test.mjs](../db/tests/factors.test.mjs).

## Kurz erklärt

1. Die **Originaldateien** der Behörden liegen unverändert in `data/factors/raw/`, mit Prüfsumme (SHA-256).
2. Ein **Rezept** je Veröffentlichung (`recipes/`) sagt, welche Datei, welche Version, welche Lizenz.
3. Eine **Zuordnung** je Herausgeber (`mappings/`) sagt, welche Zeile der Quelle zu welchem unserer Faktor-Codes gehört.
4. `node db/tools/build-factor-sets.mjs` erzeugt daraus die **Faktor-Sätze** (`sets/*.json`). Das Ergebnis ist reproduzierbar; ein Test prüft, dass die eingecheckten Sätze exakt aus den Originalen entstehen.
5. `node db/tools/import-factors.mjs <db-datei>` schreibt die Sätze in die Datenbank eines Unternehmens. Neue Datenbank: `--init` anhängen.

Die Werkzeuge kopieren nur veröffentlichte Werte. Gerechnet wird nichts außer einer Plausibilitätsprüfung (siehe unten).

## Quellen

| Satz | Herausgeber | Bezugsjahr | Lizenz | Inhalt |
| --- | --- | --- | --- | --- |
| `uba-1.1` | UBA, Liste Emissionsfaktoren für die THG-Bilanzierung von Organisationen, v1.1 | 2023 | CC0 1.0 | Brennstoffe, Strom, Vorketten, Verkehr |
| `uba-2.1` | dieselbe Liste, v2.1 | 2024 | CC0 1.0 | wie oben |
| `desnz-2026` | UK DESNZ Conversion Factors 2026, Flat file v1.2 | 2026 | Open Government Licence v3.0 | Materialien, Abfall (UK-Werte, Region `GB`) |
| `bafa-3.4` | BAFA, Informationsblatt CO2-Faktoren (EEW), Version 3.4, gültig ab 01.06.2026 | – | keine Angabe | nur Maßnahmen-Rechner: förderrelevante CO2-Einsparung (Erdgas, Diesel, Flüssiggas, drei Stromfaktoren) |
| `custom-refrigerants-1` | eigene Festlegung | – | – | Kältemittel: 1 kg Leckage = 1 kg Gemisch; GWP aus Bestandteilen |

Die BAFA-Werte sind Förder-Rechenwerte (nur CO2, Strom fest 0,435 bzw. 0,107, je kWh Heizwert). Sie fließen nie in die Bilanz: Satz und Codes tragen `purpose = funding`, ein Test prüft das. Sie liegen nur als PDF vor; die Werte sind von Hand mit Tabelle und Zeile übernommen, die PDF liegt mit Prüfsumme in `raw/`.

Die UBA-Liste ist seit 2025 die offizielle deutsche Faktorliste für Unternehmensbilanzen und unsere Hauptquelle. Sie deckt Materialien und Abfall nicht ab, deshalb DESNZ.

## Regeln

- **Faktor-Codes sind stabil** (`codes.json`): gleicher Code = gleiche Bedeutung, Einheit und Systemgrenze in jeder Version. Der Import lehnt Abweichungen ab.
- **Versionen sind eingefroren:** Ein importierter Satz wird nie geändert. Neue Werte = neue Version. Sobald ein Rechenlauf einen Satz nutzt, kann auch nichts mehr hinzukommen (Trigger).
- **Welcher Satz für welches Jahr** steht in `config_value` `factor_sets_by_year`: 2023 nutzt UBA v1.1, ab 2024 UBA v2.1 (neueste Liste), dazu DESNZ 2026 und die Kältemittel-Festlegung.
- **Treibhausgase einzeln, gerechnet wird mit AR6:** UBA liefert CO2, CH4 und N2O getrennt; wir speichern die Gase einzeln, der Rechenkern (AP5) multipliziert mit AR6-Werten. Wo die Quelle nur CO2e liefert (DESNZ), wird CO2e mit Kennzeichen `gwp_basis = AR5` übernommen.
- **Plausibilitätsprüfung:** Die Summe der Einzelgase (mit AR5) muss zum CO2e-Wert der Quelle passen (±1,5 %). Passt es nicht, übernehmen wir nur das CO2e und vermerken es. Das betrifft in UBA v1.1 den Lkw-Faktor (Methan-Wert dort offensichtlich falsch, in v2.1 korrigiert).
- **Erdgas** steht je kWh Brennwert (Hs) in der Liste, also passend zur Gasrechnung; keine Umrechnung nötig.
- **Strom standortbasiert** enthält laut UBA rund 5 % Netzverluste.

## Lücken und Hinweise

- Kein kostenloser Faktor für **Lacke** und **gefährliche Abfälle** angebunden (Test kennt diese Lücke ausdrücklich).
- **Marktbasiert Scope 2:** Faktor kommt aus dem Stromvertrag (Stromkennzeichnung). Für Strom ohne Nachweis fehlt ein Residualmix (AIB, nicht in der freigegebenen Quellenliste).
- **Flugreisen** ohne Nicht-CO2-Effekte (RFI), so wie die UBA-Liste.
- **DESNZ-Materialwerte** sind britische Näherungen (z. B. Stahl = „steel cans“, Primärherstellung). Entschieden: DESNZ jetzt, deutsche ProBas-Werte später als neue Version unter denselben Codes.

## Neue Version einspielen

1. Originaldatei nach `data/factors/raw/` legen, Prüfsumme bilden (`sha256sum`).
2. Neues Rezept in `recipes/` anlegen (Version, Datum, Lizenz, Prüfsumme).
3. `node db/tools/build-factor-sets.mjs` ausführen, dann `node --test db/tests/*.test.mjs`.
4. In einer neuen Konfigurationsversion `factor_sets_by_year` anpassen. Vorjahre bleiben unverändert; eine Neuberechnung braucht Freigabe und Begründung.
