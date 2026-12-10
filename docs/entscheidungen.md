# Entscheidungen

| Datum | Thema | Entscheidung |
| --- | --- | --- |
| 2026-12-10 | Daten | Erst Demo-Daten eines fiktiven Unternehmens, ab Phase 3 echte Verbräuche über Importe und Schnittstellen |
| 2026-12-10 | Betriebssystem | Windows-Kiosk, daher Tauri 2 mit WebView2 |
| 2026-12-10 | Emissionsfaktoren | Nur kostenlose Quellen (UBA, BAFA, DESNZ, ProBas/GEMIS), versioniert importiert, kein Live-Abruf |
| 2026-12-10 | KI-Automatisierung | KI macht nur Vorschläge, jede Übernahme gibt ein Mensch frei; KI rechnet nie selbst |
| 2026-12-10 | KI-Betrieb | Cloud-KI (z. B. Claude) mit EU-Verarbeitung, nicht im Offline-Kiosk; EU-Datenresidenz vor Echtbetrieb prüfen |
| 2026-12-10 | Repository | Privates GitHub-Repo `sustainability-demonstrator` |
| 2026-12-10 | Branche | Beispielunternehmen aus dem produzierenden Gewerbe (Werk, Prozesswärme, Fuhrpark, Ladepark) |
| 2026-12-10 | Einsatz | Zwei Modi: Besuchermodus (Messe, selbsterklärend) und Präsentationsmodus (Kundentermin, mehr Tiefe) |
| 2026-12-10 | Bildschirm | Noch offen; Entwicklung für 4K, Hardware-Empfehlung mit Preisrahmen in AP1 |
| 2026-12-10 | Code-Aufteilung | App unter `app/`, Rechenkern als eigenes Paket `packages/core` ohne Oberflächen-Abhängigkeit, damit er getrennt testbar ist (AP8) |
| 2026-12-10 | Paketverwaltung | npm-Workspaces statt pnpm: unter Windows ohne Zusatzwerkzeug nutzbar; Wechsel später ohne Aufwand möglich (AP8) |
| 2026-12-10 | 3D-Dateien | Fertige glTF-Modelle und Texturen über Git LFS im Repo (`assets/3d/`), Blender-Quelldateien extern in einem Cloud-Ordner; schont das LFS-Kontingent (O-09, AP8) |
| 2026-12-10 | Tests und CI | Vitest für Rechenkern und App; GitHub Actions prüft jeden PR (Typen, Tests, Build). Windows-Installer nur auf Knopfdruck, um Actions-Minuten zu sparen (AP8) |

## Offene Punkte

| Nr. | Frage | Wann zu klären | Auswirkung |
| --- | --- | --- | --- |
| O-01 | Konkreter Bildschirm: Größe, Multitouch-Punkte, Rechner und Grafikkarte | AP1 (Empfehlung), spätestens vor AP11 | Leistungsbudget, Bedienelemente, Kiosk-Test |
| O-02 | Welche Scope-3-Kategorien zeigt die Demo? | AP1 | Demo-Daten, Faktoren, Drilldown |
| O-03 | Welche Kostenarten zeigt die Demo (Energie, CO2-Abgabe, Maßnahmen, interner CO2-Preis)? | AP1 | Rechenkern, Ansichten |
| O-04 | Sprachen am Bildschirm: nur Deutsch oder auch Englisch? | AP1 | Texte, Übersetzbarkeit der Oberfläche von Anfang an |
| O-05 | Betrieb dauerhaft offline oder gelegentlich vernetzt (Updates, Faktor-Importe)? | AP1 | Update-Weg, Fernwartung |
| O-06 | Branding / Corporate Design vorhanden? | AP2 | Designsystem |
| O-07 | Mehrere Personen gleichzeitig am Bildschirm? | AP2 | Gesten, Bedienkonzept |
| O-08 | Wer erstellt die 3D-Modelle (David, Agentur oder Claude über Blender)? | vor AP7 | Zeitplan, Qualität |

Ist ein Punkt geklärt, wandert er als Entscheidung in die Tabelle oben.
