# Arbeitspakete

Jedes Arbeitspaket (AP) hat ein abgeschlossenes Ergebnis, wird separat gestartet und bekommt einen eigenen Branch und Pull Request. Ein AP startet erst, wenn alle Pakete in „hängt ab von“ abgeschlossen sind.

| AP | Paket | Ergebnis | hängt ab von | Phase | Status |
| --- | --- | --- | --- | --- | --- |
| AP0 | Projekt-Setup | Repo, Ordnerstruktur, Konzept und Arbeitspakete im Repo, Arbeitsregeln | – | 1 | erledigt |
| AP1 | Fachkonzept festzurren | Beispielunternehmen, Standorte, Scope-3-Kategorien, Kostenarten, Kennzahlen, Hardware-Empfehlung | – | 1 | erledigt |
| AP2 | UX und Design | Bildschirmabläufe, Drilldown-Pfade, Besucher- und Präsentationsmodus, Designsystem, klickbarer Prototyp | AP1 | 1 | erledigt |
| AP3 | Datenmodell | Datenbankschema (SQLite), Datenpunktkatalog (VS B3, ESRS-E1-Platzhalter), versionierte Konfiguration | AP1 | 1 | erledigt |
| AP4 | Faktor-Bibliothek | Import und Versionierung UBA, BAFA, DESNZ, ProBas mit Quellenangabe | AP3 | 2 | erledigt |
| AP5 | Rechenkern | CO2e- und Kostenberechnung je Scope, Herleitung für den Info-Button, Faktor-Anpassungen, automatisierte Tests | AP3, AP4 | 2 | erledigt |
| AP6 | Demo-Daten | plausibler Datensatz für das Beispielunternehmen (mehrere Jahre, stündliche Stromdaten) | AP1, AP3 | 2 | erledigt |
| AP7 | 3D-Szene | Blender-Modell, optimierte glTF-Dateien, Leistungsbudget | AP1, AP2 | 2 | erledigt |
| AP8 | App-Grundgerüst | Tauri-2-App mit React und React Three Fiber, Kiosk-Rahmen, Bildratenmessung | AP0 | 2 | erledigt |
| AP9 | Dashboard und Drilldown | alle Ansichten mit echten Berechnungen, Umschalter CO2e/Euro/Jahr | AP2, AP5, AP6, AP8, AP18 | 2 | erledigt |
| AP10 | 3D und Animationen | Szene eingebunden, Kamerafahrten, Hervorhebungen, Attract-Modus | AP7, AP8, AP9 | 2 | erledigt |
| AP11 | Kiosk-Test | Test auf Zielhardware, Autostart, Absturzschutz, Abnahme Demonstrator 1.0 | AP10, Hardware | 2 | in Arbeit (Vortest auf Davids PC erledigt, Zielhardware fehlt) |
| AP12 | Datei-Import | CSV/Excel-Import mit Prüfregeln und Prüfliste | AP5 | 3 | offen |
| AP13 | KI-Datenzuordnung | KI-Vorschläge für unbekannte Daten mit Freigabe und Protokoll | AP12 | 3 | offen |
| AP14 | Geräteschnittstellen | Adapter für Zähler, Heizung, Ladesäulen (OCPP) | AP12 | 3 | offen |
| AP15 | KI-Rechtsmonitoring | wöchentliche Prüfung der Quellen, Änderungsvorschläge mit Freigabe | AP3, AP5 | 4 | offen |
| AP16 | ESRS-Ausbau | vollständige E1-Datenpunkte, Ziele, Übergangsplan, Export | AP5 | 4 | offen |
| AP17 | Faktor-Bibliothek in der App | Faktoren ansehen und suchen, Anpassung mit Grund und Freigabe anlegen, Info-Button-Verknüpfung | AP5, AP9 | 2 | erledigt |
| AP18 | Szenarien und Zielpfad | Szenario-Rechner im Kern (Ist + Maßnahmen), Zielpfad 2030, Maßnahmen-Rechner (Amortisation, Vermeidungskosten, BAFA), Rechenweg für den Info-Button | AP5, AP6 | 2 | erledigt |
| AP19 | Automatische Updates | Release-Bau bei Merge auf main, Installer im öffentlichen Release-Repo, Tauri-Updater mit Knopf im Präsentationsmodus ([updates.md](updates.md)) | AP8, AP11 | 2 | in Arbeit |

**Reihenfolge:** AP0 und AP1 laufen parallel. Danach AP2, AP3 und AP8 parallel. Kritischer Pfad zum Demonstrator 1.0: AP1 → AP3 → AP4 → AP5 → AP9 → AP10 → AP11.

## Abhängigkeiten als Grafik

```mermaid
flowchart LR
  AP0[AP0 Setup] --> AP8[AP8 App-Grundgerüst]
  AP1[AP1 Fachkonzept] --> AP2[AP2 UX und Design]
  AP1 --> AP3[AP3 Datenmodell]
  AP1 --> AP6[AP6 Demo-Daten]
  AP1 --> AP7[AP7 3D-Szene]
  AP2 --> AP7
  AP3 --> AP4[AP4 Faktor-Bibliothek]
  AP3 --> AP5[AP5 Rechenkern]
  AP4 --> AP5
  AP3 --> AP6
  AP2 --> AP9[AP9 Dashboard und Drilldown]
  AP5 --> AP9
  AP6 --> AP9
  AP8 --> AP9
  AP7 --> AP10[AP10 3D und Animationen]
  AP8 --> AP10
  AP9 --> AP10
  AP10 --> AP11[AP11 Kiosk-Test]
  HW([Zielhardware]) --> AP11
  AP5 --> AP12[AP12 Datei-Import]
  AP12 --> AP13[AP13 KI-Datenzuordnung]
  AP12 --> AP14[AP14 Geräteschnittstellen]
  AP3 --> AP15[AP15 KI-Rechtsmonitoring]
  AP5 --> AP15
  AP5 --> AP16[AP16 ESRS-Ausbau]
  AP5 --> AP17[AP17 Faktor-Bibliothek in der App]
  AP9 --> AP17
  AP5 --> AP18[AP18 Szenarien und Zielpfad]
  AP6 --> AP18
  AP18 --> AP9
  AP8 --> AP19[AP19 Automatische Updates]

  classDef krit stroke-width:3px;
  class AP1,AP3,AP4,AP5,AP9,AP10,AP11 krit;
```

Dick umrandet: kritischer Pfad.
