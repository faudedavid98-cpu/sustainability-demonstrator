# Arbeitspakete

Jedes Arbeitspaket (AP) hat ein abgeschlossenes Ergebnis, wird separat gestartet und bekommt einen eigenen Branch und Pull Request. Ein AP startet erst, wenn alle Pakete in „hängt ab von“ abgeschlossen sind.

| AP | Paket | Ergebnis | hängt ab von | Phase | Status |
| --- | --- | --- | --- | --- | --- |
| AP0 | Projekt-Setup | Repo, Ordnerstruktur, Konzept und Arbeitspakete im Repo, Arbeitsregeln | – | 1 | in Arbeit |
| AP1 | Fachkonzept festzurren | Beispielunternehmen, Standorte, Scope-3-Kategorien, Kostenarten, Kennzahlen, Hardware-Empfehlung | – | 1 | in Review |
| AP2 | UX und Design | Bildschirmabläufe, Drilldown-Pfade, Besucher- und Präsentationsmodus, Designsystem, klickbarer Prototyp | AP1 | 1 | offen |
| AP3 | Datenmodell | Datenbankschema (SQLite), ESRS-E1-Datenpunktkatalog, versionierte Konfiguration | AP1 | 1 | offen |
| AP4 | Faktor-Bibliothek | Import und Versionierung UBA, BAFA, DESNZ, ProBas mit Quellenangabe | AP3 | 2 | offen |
| AP5 | Rechenkern | CO2e- und Kostenberechnung je Scope, Szenarien, automatisierte Tests | AP3, AP4 | 2 | offen |
| AP6 | Demo-Daten | plausibler Datensatz für das Beispielunternehmen (mehrere Jahre, stündliche Stromdaten) | AP1, AP3 | 2 | offen |
| AP7 | 3D-Szene | Blender-Modell, optimierte glTF-Dateien, Leistungsbudget | AP1, AP2 | 2 | offen |
| AP8 | App-Grundgerüst | Tauri-2-App mit React und React Three Fiber, Kiosk-Rahmen, Bildratenmessung | AP0 | 2 | offen |
| AP9 | Dashboard und Drilldown | alle Ansichten mit echten Berechnungen, Umschalter CO2e/Euro/Jahr | AP2, AP5, AP6, AP8 | 2 | offen |
| AP10 | 3D und Animationen | Szene eingebunden, Kamerafahrten, Hervorhebungen, Attract-Modus | AP7, AP8, AP9 | 2 | offen |
| AP11 | Kiosk-Test | Test auf Zielhardware, Autostart, Absturzschutz, Abnahme Demonstrator 1.0 | AP10, Hardware | 2 | offen |
| AP12 | Datei-Import | CSV/Excel-Import mit Prüfregeln und Prüfliste | AP5 | 3 | offen |
| AP13 | KI-Datenzuordnung | KI-Vorschläge für unbekannte Daten mit Freigabe und Protokoll | AP12 | 3 | offen |
| AP14 | Geräteschnittstellen | Adapter für Zähler, Heizung, Ladesäulen (OCPP) | AP12 | 3 | offen |
| AP15 | KI-Rechtsmonitoring | wöchentliche Prüfung der Quellen, Änderungsvorschläge mit Freigabe | AP3, AP5 | 4 | offen |
| AP16 | ESRS-Ausbau | vollständige E1-Datenpunkte, Ziele, Übergangsplan, Export | AP5 | 4 | offen |

**Reihenfolge:** AP0 und AP1 laufen parallel. Danach AP2, AP3 und AP8 parallel. Kritischer Pfad zum Demonstrator 1.0: AP1 → AP3 → AP4 → AP5 → AP9 → AP10 → AP11.
