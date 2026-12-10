# Datenmodell (AP3)

Stand: 2026-12-10. Schema: [db/schema/](../db/schema/), Datenpunktkatalog: [db/catalog/datapoints.json](../db/catalog/datapoints.json), Prüfungen: [db/tests/](../db/tests/).

## Grundidee in fünf Sätzen

1. Eine SQLite-Datei enthält genau ein Unternehmen (Demo oder später ein echtes).
2. Alles hängt an zwei Bäumen: **Organisation** (Unternehmen → Standort → Gebäude → Bereich) und **Emissionen** (Scope → Kategorie → Quelle → Unterquelle). Jeder Drilldown ist ein Schritt in einem der beiden Bäume.
3. Rohdaten (Verbräuche, Mengen, Ausgaben) werden nie überschrieben. Eine Korrektur ist ein neuer Datensatz, der den alten ablöst.
4. Emissionsfaktoren werden je Veröffentlichung (z. B. UBA 2026) als unveränderliche Version importiert.
5. Eine Berechnung ist ein **Rechenlauf**: Er hält fest, welche Faktor-Versionen, welche Konfiguration und welche Rechenkern-Version benutzt wurden. Nach Freigabe ist er eingefroren. Pro Jahr gilt genau ein freigegebener Lauf.

## Bausteine

```mermaid
erDiagram
  org_unit ||--o{ org_unit : "Teil von"
  org_unit ||--o{ emission_source : hat
  org_unit ||--o{ org_metric : "Umsatz, Menge"
  ghg_category ||--o{ emission_source : ordnet
  emission_source ||--o{ emission_source : Unterquelle
  emission_source ||--o{ data_stream : "Zähler, Rechnung"
  data_stream ||--o{ activity_record : Werte
  data_stream ||--o{ factor_assignment : "welcher Faktor"
  factor_set ||--o{ emission_factor : enthält
  calculation_run ||--o{ calculation_result : Herleitung
  calculation_run ||--o{ cost_result : Kosten
  calculation_run }o--o{ factor_set : "benutzt"
  activity_record ||--o{ calculation_result : ""
  emission_factor ||--o{ calculation_result : ""
  energy_contract ||--o{ calculation_result : "marktbasiert"
  datapoint ||--o{ datapoint_value : ""
  calculation_run ||--o{ datapoint_value : ""
```

| Bereich | Tabellen | wofür |
| --- | --- | --- |
| Organisation | `org_unit`, `org_metric` | Standortbaum, Umsatz, Produktionsmenge, Beschäftigte je Jahr |
| Emissionsachse | `ghg_category`, `emission_source`, `data_stream` | Scope und Kategorie nach GHG Protocol, Anlagen mit 3D-Knoten, Zähler und Rechnungen |
| Rohdaten | `activity_record`, `import_batch` | Menge je Zeitraum (15 Minuten bis Jahr), Datenqualität, Herkunft |
| Faktoren | `factor_set`, `emission_factor`, `gwp_value`, `factor_assignment` | Quelle, Version, Jahr, Region, Gas, Systemgrenze; GWP nach AR6 |
| Marktbasiert Scope 2 | `energy_contract` | Ökostrom-Anteil, Herkunftsnachweise, Lieferantenfaktor |
| Kosten | `price`, `cost_result` | Energiepreise, BEHG, ETS 2, interner CO2-Preis |
| Ergebnisse | `calculation_run`, `calculation_result` | jede Zeile = Rohwert × Faktor × GWP, also die Herleitung für den letzten Drilldown-Schritt |
| Steuerung | `target`, `measure`, `scenario` | Zielpfad, Maßnahmen-Rechner, Szenarien |
| Berichtsdatenpunkte | `datapoint`, `datapoint_value` | generisch: Standard + Version + Datenpunkt-ID, Regel als JSON |
| KI | `ai_suggestion` | nur Vorschläge; Freigabe ohne Namen technisch nicht möglich |
| Protokoll | `change_log` + Trigger | jede Datenänderung, Freigabe und KI-Entscheidung |
| Konfiguration | `config_set`, `config_value`, `translation` | versionierte Einstellungen, Texte Deutsch/Englisch |

## Wichtige Regeln im Schema

- **Keine Doppelzählung bei Unterzählern:** Ein Unterzähler (z. B. Druckluft) zeigt auf seinen Hauptzähler. Der Rechenkern verteilt den Hauptzähler auf Unterzähler plus „Rest“.
- **Scope 2 doppelt:** Ergebnisse tragen `location` oder `market`. Summen nutzen standortbasiert (VS-Pflicht), marktbasiert wird zusätzlich gezeigt.
- **Vorkette:** Die Vorkette von Gas, Diesel und Strom wird automatisch als Scope 3 Kategorie 3 gebucht (eigene Faktor-Zuordnung mit Systemgrenze `upstream`).
- **Kältemittel-Gemische** (R410A) werden aus ihren Bestandteilen gerechnet, damit die Herleitung sichtbar bleibt.
- **Datenbank prüft selbst:** Rohdaten nicht änderbar, Faktoren nicht änderbar, freigegebene Läufe eingefroren, nur ein Unternehmen je Datei, KI-Vorschlag nur mit Namen freigebbar. Getestet in `db/tests/`.

## Berichtsstandard: Hinweis zur Benennung

Die EU-Kommission hat den VSME am 3. Juli 2026 als **„Voluntary Standard“ (VS)** per delegiertem Rechtsakt C(2026)5011 übernommen. Inhaltlich ist das Basismodul B3 (Energie und Treibhausgase) gleich geblieben, die Nummerierung der Datenpunkte ist aber noch gegen den endgültigen Anhang zu prüfen. Im Katalog tragen die B3-Einträge deshalb `ref_status: to_verify`. ESRS-E1-Datenpunkte sind Platzhalter für AP16.

## Gesetzte Standardwerte (änderbar in `config_value`)

| Schlüssel | Wert | Grund |
| --- | --- | --- |
| `gwp_set` | AR6 | aktueller IPCC-Bericht, von GHG Protocol und ESRS gefordert |
| `base_year` | 2023 | Entscheidung AP1 |
| `scope2_total_method` | location | VS-Pflicht ist standortbasiert |
| `internal_carbon_price_eur_per_t` | 150 | Mitte der in AP1 genannten Spanne 100 bis 200 €/t |

## Abgrenzung

Nicht in AP3: konkrete Faktorwerte und Import (AP4, siehe [faktor-bibliothek.md](faktor-bibliothek.md); Migration `0003_factor_library.sql` ergänzt Herkunftsangaben, Kältemittel-Gemische und die Faktor-Version je Jahr), Rechenregeln im Code (AP5), Demo-Datenreihen (AP6), Anbindung an die App (AP9).
