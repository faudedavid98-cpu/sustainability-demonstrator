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
| 2026-12-10 | Bildschirm | Entwicklung für 4K; Hardware-Klasse siehe Zeile Hardware |
| 2026-12-10 | Zielgruppe | Mittelstand (VSME-Umfang): Beispielwerk ca. 400 Beschäftigte, ein Werk plus Lager, keine Konzernebene |
| 2026-12-10 | Berichtsstandard | VSME zuerst, ESRS E1 später als Ausbau (AP16); Datenpunkte generisch referenziert |
| 2026-12-10 | Scope 3 | 8 wesentliche Kategorien (1, 3, 4, 5, 6, 7, 9, 12) mit Daten, übrige begründet nicht relevant |
| 2026-12-10 | Produkt Beispielwerk | Metallteile-Zulieferer (Zerspanung, Härteofen mit Gas, Lackierung, Montage) |
| 2026-12-10 | Emissionsquellen | Alle 9 Quellen: Härteofen, Heizung, Notstrom, Kältemittel, Fuhrpark, Strombezug, PV, Ladepark, Druckluft/Lackieranlage |
| 2026-12-10 | Kosten | Energiekosten, CO2-Preis (BEHG, ETS 2), interner CO2-Preis und Maßnahmen-Rechner (Investition, Einsparung, Amortisation) |
| 2026-12-10 | Kennzahlen | VSME-Pflicht plus CO2e je t Produkt, Veränderung zum Basisjahr, Zielpfad, Datenqualität; kein Benchmark |
| 2026-12-10 | Sprachen | Deutsch und Englisch umschaltbar, Texte in Sprachdateien |
| 2026-12-10 | 3D-Modelle | Claude baut über Blender auf Davids Rechner aus lizenzfreien oder gekauften Modellen |
| 2026-12-10 | Design | Davids eigenes Firmen-CD; Logo, Farben und Schrift liefert David bis AP2 |
| 2026-12-10 | Hardware | Einstiegsklasse ca. 4.000–6.000 € netto: 65 Zoll 4K PCAP-Touch, Mini-PC mit GPU, Rollständer; ein Gerät für Messe und Kundentermin |
| 2026-12-10 | Name Beispielwerk | Musterwerk Metall GmbH |
| 2026-12-10 | Zeitraum Demo-Daten | 2023 bis 2026, Basisjahr 2023, Zielpfad bis 2030 |
| 2026-12-10 | Netzbetrieb | Kiosk läuft offline; Updates und neue Faktoren automatisch, sobald er im WLAN ist (Tauri-Updater, signierte Pakete) |
| 2026-12-10 | Datenbank-Aufteilung | Eine SQLite-Datei je Unternehmen (Demo und jedes echte Unternehmen getrennt); Kundendaten kommen so nie versehentlich auf den Messe-Kiosk |
| 2026-12-10 | Faktor-Versionen | Vorjahre bleiben mit ihren damaligen Faktoren eingefroren; Neuberechnung nur auf Knopfdruck mit Freigabe und Begründung (neuer Rechenlauf, alter bleibt sichtbar) |
| 2026-12-10 | Geschichte Demo-Daten | „Fortschritt mit Rückschlag“: Maßnahmen wirken (PV-Ausbau 2024, Ökostrom 2025, E-Autos, Wärmepumpe und Brenneroptimierung 2026), 2024 frisst ein Produktionsplus einen Teil der Einsparung |
| 2026-12-10 | Klimaziel Musterwerk | Scope 1+2 minus 42 % und Scope 3 minus 25 % bis 2030, Basisjahr 2023 (Scope 1+2 orientiert am SBTi-Weg für KMU) |
| 2026-12-10 | Zielpfad Scope 2 | Zielerreichung wird standortbasiert (physisch, ohne Ökostrom-Zertifikate) gemessen; marktbasiert wird weiterhin als Zusatzwert gezeigt (`config_value.target_scope2_method = location`) |

## Offene Punkte

| Nr. | Frage | Wann zu klären | Auswirkung |
| --- | --- | --- | --- |
| O-07 | Mehrere Personen gleichzeitig am Bildschirm? | AP2 | Gesten, Bedienkonzept |
| O-09 | Große Binärdateien (Blender, glTF): Git LFS oder getrennte Ablage? Git LFS ist im kostenlosen GitHub-Plan auf wenige GB begrenzt. | vor AP7 | Repo-Größe, Kosten |

Ist ein Punkt geklärt, wandert er als Entscheidung in die Tabelle oben.
