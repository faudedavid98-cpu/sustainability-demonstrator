# Demo-Daten (AP6)

Stand: 2026-12-10. Generator: [db/demo/](../db/demo/), Prüfungen: [db/tests/demo.test.mjs](../db/tests/demo.test.mjs), Jahreswerte zum Nachschauen: [data/demo/annual-totals.json](../data/demo/annual-totals.json).

## Kurz gesagt

- `node db/demo/generate.mjs` erzeugt `data/demo/musterwerk-metall.sqlite` (Schema aus `db/schema/`, ca. 3 Sekunden, ca. 115 MB). Die Datei ist erzeugt und deshalb nicht im Repository.
- Gleicher Startwert (Seed) ergibt immer exakt die gleichen Daten. Ein Test vergleicht die Jahreswerte mit `annual-totals.json`.
- Der Generator erzeugt nur **Rohdaten** (Verbräuche, Mengen, Ausgaben). Emissionen rechnet ausschließlich der Rechenkern (AP5).

## Was drin ist

| Bereich | Inhalt | Auflösung |
| --- | --- | --- |
| Organisation | Musterwerk Metall GmbH, Hauptwerk (Zerspanung, Härterei, Lackiererei, Verwaltung, Außengelände mit Ladepark), Logistiklager | – |
| Kennzahlen je Jahr | Umsatz, Produktionsmenge, Beschäftigte, Flächen | Jahr |
| Strom Hauptwerk | Netzbezug, Gesamtverbrauch, Unterzähler Zerspanung, Druckluft, Absaugung, Lackieranlage, Ladepark, Wärmepumpe (ab 2026), PV-Erzeugung, Einspeisung | Stunde |
| Strom Lager | Rechnung | Monat |
| Erdgas | Hauptzähler (Rechnung), Unterzähler Härteofen und Heizkessel; Lager separat | Monat / Tag |
| Fuhrpark | Tankkarten Pkw Diesel/Benzin, Transporter, Flüssiggas Stapler | Monat |
| Notstrom, Kältemittel | Betriebsbuch, Wartungsprotokoll | Monat / Ereignis |
| Scope 3 | Stahl (2 Lieferanten), Aluminium, Lacke, Verpackung, Transporte rein/raus (tkm), Abfall, Geschäftsreisen, Pendeln (Umfrage), Entsorgung verkaufter Teile | Monat / Jahr |
| Verträge und Preise | Stromvertrag grau bis 2024, Ökostrom mit Herkunftsnachweisen ab 2025; Energie-, Netz-, Leistungs- und CO2-Preise je Jahr | Jahr |
| Steuerung | 5 umgesetzte und 5 geplante Maßnahmen (Wirkung im einheitlichen Format aus AP18, siehe [szenarien.md](szenarien.md)), Szenarien „Umgesetzt“ und „Plan 2030“, Klimaziele 2030: Scope 1+2 minus 42 %, Scope 3 minus 25 % (Basis 2023) | – |
| Texte | alle Namen Deutsch und Englisch | – |

## Geschichte 2023 bis 2026 (entschieden 2026-12-10: Fortschritt mit Rückschlag)

| Jahr | Was passiert |
| --- | --- |
| 2023 | Basisjahr, 9.800 t Produktion, 400 kWp PV, Graustrom |
| 2024 | Produktion +8 %, mehr Gas und Strom (Rückschlag); PV-Erweiterung auf 950 kWp ab Juli; Zählerausfall Zerspanung 3 Tage (Schätzwerte); Gasrechnung November korrigiert |
| 2025 | Ökostrom mit Herkunftsnachweisen; erste E-Autos und E-Stapler; 25 % CO2-armer Stahl |
| 2026 | Wärmepumpe ersetzt 75 % der Gasheizung; Brenneroptimierung Härteofen −8 % ab März; 35 % CO2-armer Stahl |

Alle Werte, die sich über die Zeit ändern, stehen gesammelt im Objekt `STORY` in `db/demo/plant.mjs`.

## Wichtige Regeln für den Rechenkern (AP5)

- **Zeit:** Alle Zeitstempel in UTC. Tage, Monate und Jahre beginnen um Mitternacht **Ortszeit** (Europe/Berlin). Ein Jahr beginnt also z. B. am `2022-12-31T23:00:00Z`. Die Zuordnung zum Berichtsjahr muss in Ortszeit erfolgen.
- **Strom-Unterzähler:** Die Unterzähler messen echten Verbrauch, also inklusive PV-Strom. Sie hängen deshalb am abgeleiteten Stream `el_consumption` (= Netzbezug + PV-Eigenverbrauch), nicht am Netzbezug. Scope 2 entsteht nur aus `el_grid_import`; der Rechenkern verteilt ihn anteilig nach `el_consumption` auf Unterzähler und Rest.
- **PV:** `pv_generation` minus `pv_feed_in` ist der Eigenverbrauch (erneuerbarer Strom für VS B3). Einspeisung bringt Erlös (`price.kind = feed_in`).
- **Gas** ist in kWh Brennwert (Hs) wie auf der Rechnung. AP4 liefert dafür einen UBA-Faktor direkt je kWh Hs, eine Umrechnung entfällt.
- **Diesel** gibt es als Faktor zweimal: `diesel.stationary.*` für das Notstromaggregat, `diesel.mobile.*` für den Fuhrpark (Auswahl über `factor_assignment`).
- **Noch ohne Faktor in AP4:** `paint_purchased` und `waste_hazardous` (Lücke in AP4 dokumentiert).
- **Hauptzähler Gas** ist monatlich, die Unterzähler täglich; der Rest (Kantine, Warmwasser, ca. 1 %) bleibt am Hauptzähler.
- **Korrekturen:** Die fehlerhafte Gasrechnung November 2024 ist über `superseded_by` abgelöst und darf nicht mitgezählt werden.
- **Zielpfad:** Zielerreichung Scope 1+2 standortbasiert (`target_scope2_method = location`, entschieden 2026-12-10); marktbasiert nur als Zusatzwert.
- **Kategorie 3 (Vorkette)** hat keine eigenen Daten; sie entsteht aus Scope 1 und 2.
- **Preise** für Brennstoffe sind ohne CO2-Preis-Anteil; der CO2-Preis (BEHG) wird separat gerechnet.
- **Faktor-Zuordnungen** (`factor_assignment`) fehlen noch bewusst: Sie hängen an den Faktor-Codes aus AP4 (`<activity_type>.<boundary>`) und kommen mit AP5.

## Kosten in Scope 3 (ab Generator 1.1.0)

Preise je Menge, fiktiv aber plausibel, in `PRICES` (db/demo/plant.mjs): Material je t (wie `MATERIAL_PRICE_EUR_PER_T`), Lkw-Fracht 0,105 bis 0,118 €/tkm, Kilometergeld 0,30 €/km, Bahn und Flug je pkm, Gewerbeabfall und gefährlicher Abfall je t, Schrott als Erlös je t. 2026 ergibt das rund 18,5 Mio € in Scope 3 (Material 18 Mio €, Fracht 1 Mio €, Abfall netto ein Erlös von 0,5 Mio €). Pendeln und Lebensende haben keine Firmenkosten. Der Aufpreis für CO₂-armen Stahl steckt nur in `spend_eur`, nicht im Durchschnittspreis.

## Bekannte Vereinfachungen

- Wetter, Sonnenstand und Schichtbetrieb sind einfache Modelle, kein echtes Wetterjahr.
- Stündlich statt viertelstündlich (echte Lastgangzähler liefern 15 Minuten).
- Die Datei ist groß, weil das Änderungsprotokoll (`change_log`) jeden einzelnen Messwert noch einmal speichert (ca. 75 von 115 MB). Für echte 15-Minuten-Daten sollte das Protokoll je Importlauf statt je Zeile schreiben (neue Migration, Vorschlag für AP12).
