# Konzept (Kurzfassung)

Das ausführliche, laufend gepflegte Konzept mit Quellen: [Konzept: Nachhaltigkeits-Demonstrator (Claude Doc)](https://claude.ai/artifact/K2txiHc5M8ikXVmwwNFgc7). Diese Datei fasst den Stand vom 2026-12-10 zusammen.

## Ziel

Touch-Kiosk-Demonstrator für Nachhaltigkeitsberichterstattung: CO2e nach Scope 1, 2 und 3 plus Kosten, Drilldown an jeder Stelle, flüssige Animationen und 3D-Elemente aus Blender, hohe Performance. Später automatische Berechnung aus Verbrauchsdaten und Erweiterung auf vollständige ESRS-Berichterstattung.

## Regulatorischer Rahmen (Stand Dezember 2026)

- **Rechenmethode:** GHG Protocol. Scope 2 standort- und marktbasiert. Scope 3 in 15 Kategorien. Scope-2-Revision mit stündlichem Abgleich in Arbeit (Konsultation Q2 2027, neuer Standard Q4 2028), daher Strom- und Ladedaten möglichst stündlich speichern.
- **CSRD nach Omnibus I** (RL (EU) 2026/470, in Kraft seit 18.03.2026): Pflicht nur für Unternehmen mit mehr als 1.000 Beschäftigten und mehr als 450 Mio. € Umsatz, ab Geschäftsjahr 2027. Wertschöpfungskette bis 1.000 Beschäftigte geschützt (VSME-Umfang).
- **Vereinfachte ESRS** (DelVO (EU) 2026/1463): verpflichtend ab GJ 2027, rund 61 % weniger Datenpunkte. Datenpunkte werden über EFRAG-Taxonomie-IDs referenziert.
- **Deutschland:** CSRD-Umsetzungsgesetz noch nicht verabschiedet. BEHG-CO2-Preis 55 bis 65 €/t (2026, für 2027 geplant), EU-ETS 2 ab 2028.

## Datenmodell (Kern)

Organisationseinheit (Baum mit Konsolidierungsmethode), Emissionsquelle/Anlage, Aktivitätsdaten (Zeitraum, Menge, Einheit, Herkunft, Qualität), Kostenposition, Emissionsfaktor (Quelle, Version, Jahr, Region, Gas, GWP AR6, Systemgrenze), Energievertrag/Nachweis, Berechnungsergebnis (mit Faktor-Version), Ziel/Maßnahme, Berichtsdatenpunkt (generisch, Standard + Version + Datenpunkt-ID). Änderungsprotokoll für alle Daten.

## Berechnung

CO2e = Summe über Gase (Aktivität × Faktor × GWP). Scope-3 dreistufig: lieferantenspezifisch, mengenbasiert, ausgabenbasiert. Kosten: Energiekosten, CO2-Kosten (BEHG), Kennzahlen und Szenarien, interner CO2-Schattenpreis. Rechenkern unabhängig von der Oberfläche und getestet.

## Bedienung

Generischer Drilldown über Organisationsachse und Emissionsachse: Start (3D-Szene + Summen) → Scope → Kategorie/Standort → Quelle mit Zeitverlauf → Herleitung (Rohwert, Faktor, Quelle, ESRS-Datenpunkt). Große Touch-Ziele, Brotkrumen, Start-Knopf, Attract-Modus, Animationen 200–400 ms. Zwei Modi: Besucher und Präsentation.

## Architektur

Tauri 2 (Windows) + React/TypeScript + React Three Fiber; Fachlogik als eigenes Modul; SQLite lokal, optional später Supabase; Import-Dienst mit Adaptern. 3D: glTF mit Draco/meshopt, KTX2-Texturen, gebackenes Licht, LOD, Instancing, Rendern bei Bedarf; Ziel 60 fps in 4K.

## KI-Komponente

Cloud-KI (EU-Verarbeitung) außerhalb des Kiosks für (1) Zuordnung unbekannter Importdaten und (2) Rechtsmonitoring. Nur Vorschläge mit menschlicher Freigabe, vollständiges Protokoll, KI rechnet nie selbst.

## Arbeitspakete und Entscheidungen

Siehe [arbeitspakete.md](arbeitspakete.md) und [entscheidungen.md](entscheidungen.md).
