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
| 2026-12-10 | Marke | Im Programm erscheint die Marke **ubineum** (Untermarke der Dachmarke Ubiverse); Farben exakt nach „Ubiverse Farbcodes 09/2025“, Logo als Vektor aus dieser Datei, Schrift Inter |
| 2026-12-10 | Hell/Dunkel | Helles Layout (weißer Grund, Text in Ubi Blue 800, Logo im Original); Grün-, Türkis- und Gelbtöne nur als Flächen, nicht als Schrift. Ersetzt das dunkle Platzhalter-Design aus AP2 |
| 2026-12-10 | Scope-Farben | ubineum-Blautreppe: Scope 1 Ubi Blue 800, Scope 2 Ubi Sky Blue 600, Scope 3 Ubi Teal 400; Flächen mit feinem blauem Rand, nie als Schriftfarbe |
| 2026-12-10 | Schrift | Inter (Schrift der CD-Datei, freie Lizenz OFL) wird in der App mitgeliefert, damit der Offline-Kiosk überall gleich aussieht |
| 2026-12-10 | Hardware | Einstiegsklasse ca. 4.000–6.000 € netto: 65 Zoll 4K PCAP-Touch, Mini-PC mit GPU, Rollständer; ein Gerät für Messe und Kundentermin |
| 2026-12-10 | Name Beispielwerk | Musterwerk Metall GmbH |
| 2026-12-10 | Zeitraum Demo-Daten | 2023 bis 2026, Basisjahr 2023, Zielpfad bis 2030 |
| 2026-12-10 | Netzbetrieb | Kiosk läuft offline; Updates und neue Faktoren automatisch, sobald er im WLAN ist (Tauri-Updater, signierte Pakete) |
| 2026-12-10 | Datenbank-Aufteilung | Eine SQLite-Datei je Unternehmen (Demo und jedes echte Unternehmen getrennt); Kundendaten kommen so nie versehentlich auf den Messe-Kiosk |
| 2026-12-10 | Faktor-Versionen | Vorjahre bleiben mit ihren damaligen Faktoren eingefroren; Neuberechnung nur auf Knopfdruck mit Freigabe und Begründung (neuer Rechenlauf, alter bleibt sichtbar) |
| 2026-12-10 | Code-Aufteilung | App unter `app/`, Rechenkern als eigenes Paket `packages/core` ohne Oberflächen-Abhängigkeit, damit er getrennt testbar ist (AP8) |
| 2026-12-10 | Bauweg 3D-Werk (AP7) | Das Skript (`tools/scene/build-plant.mjs`, `npm run scene:template`) erzeugt nur die Vorlage `assets/3d/plant.template.glb` mit Grundaufbau, Objektnamen und Ankerpunkten. Das fertige `assets/3d/plant.glb` kommt immer aus Blender (Davids Rechner) und wird vom Skript nie überschrieben. `npm run scene:check` prüft Namen, Lage und Budget gegen die Vorlage (Davids Wahl) |
| 2026-12-10 | Paketverwaltung | npm-Workspaces statt pnpm: unter Windows ohne Zusatzwerkzeug nutzbar; Wechsel später ohne Aufwand möglich (AP8) |
| 2026-12-10 | 3D-Dateien | Fertige glTF-Modelle und Texturen über Git LFS im Repo (`assets/3d/`), Blender-Quelldateien extern in einem Cloud-Ordner; schont das LFS-Kontingent (O-09, AP8) |
| 2026-12-10 | Tests und CI | Vitest für Rechenkern und App; GitHub Actions prüft jeden PR (Typen, Tests, Build). Windows-Installer nur auf Knopfdruck, um Actions-Minuten zu sparen (AP8) |
| 2026-12-10 | Hauptbildschirm | Layout A „Werk im Zentrum“: 3D-Werk bildschirmfüllend, Werte an den Anlagen, Scope-Leiste unten; gilt für beide Modi |
| 2026-12-10 | Scope 3 im 3D-Bild | Lieferwege am Szenenrand: stilisierte Lieferanten, Kunden und Pendelwege führen ins Werk, alles in einer Szene |
| 2026-12-10 | Bedienung (O-07) | Eine Person bedient; Berührungen weiterer Personen lösen nichts Ungewolltes aus (Störung abfangen) |
| 2026-12-10 | Ruhezustand (Attract) | Geführte Kamerafahrt durchs Werk (ca. 60 s) mit eingeblendeten Kernaussagen; Berührung beendet sie |
| 2026-12-10 | Moduswechsel | Präsentationsmodus über versteckte Geste (mehrfach in eine Ecke tippen), kein sichtbarer Schalter, keine PIN |
| 2026-12-10 | Präsentationsmodus | Mehr Tiefe (Rechenweg bis Faktorquelle, Datenqualität, Scope 2 standort-/marktbasiert) plus Szenarien mit Reglern für CO2-Preis und Maßnahmen; Zielpfad und Kosten ändern sich live |
| 2026-12-10 | Faktor-Hauptquelle | UBA-Liste „Emissionsfaktoren für die THG-Bilanzierung von Organisationen“ (CC0), v1.1 für 2023, v2.1 ab 2024; Originaldateien mit Prüfsumme im Repo |
| 2026-12-10 | Treibhauspotenziale | Gase einzeln speichern (CO2, CH4, N2O), Rechenkern rechnet mit AR6; nur-CO2e-Werte (z. B. DESNZ) werden als AR5 gekennzeichnet übernommen |
| 2026-12-10 | Faktor-Prüfung | Plausibilitätsprüfung Einzelgase gegen CO2e der Quelle (±1,5 %); bei Widerspruch nur CO2e der Quelle, mit Vermerk |
| 2026-12-10 | Material- und Abfallfaktoren | DESNZ 2026 (UK, OGL) jetzt, als UK-Werte gekennzeichnet; ProBas (DE) später als neue Version unter denselben Faktor-Codes |
| 2026-12-10 | BAFA-Faktoren | Nur im Maßnahmen-Rechner (förderrelevante CO2-Einsparung nach EEW), nie in der Bilanz; eigener Satz mit `purpose = funding` |
| 2026-12-10 | Geschichte Demo-Daten | „Fortschritt mit Rückschlag“: Maßnahmen wirken (PV-Ausbau 2024, Ökostrom 2025, E-Autos, Wärmepumpe und Brenneroptimierung 2026), 2024 frisst ein Produktionsplus einen Teil der Einsparung |
| 2026-12-10 | Klimaziel Musterwerk | Scope 1+2 minus 42 % und Scope 3 minus 25 % bis 2030, Basisjahr 2023 (Scope 1+2 orientiert am SBTi-Weg für KMU) |
| 2026-12-10 | Zielpfad Scope 2 | Zielerreichung wird standortbasiert (physisch, ohne Ökostrom-Zertifikate) gemessen; marktbasiert wird weiterhin als Zusatzwert gezeigt (`config_value.target_scope2_method = location`) |
| 2026-12-10 | Faktor-Anpassung | Je Faktor eigener Datensatz mit Wert, Grund, Beleg, Person und Freigabe (optional nur für einen Lieferanten); Original bleibt, nur neue Rechenläufe nutzen ihn, Info-Button zeigt beides (AP5) |
| 2026-12-10 | Faktor-Bibliothek in der App | Ansehen, Suchen und Anpassen als eigenes Paket AP17 nach AP9 |
| 2026-12-10 | Info-Button | An jeder Summe und jedem Ergebnis; der Rechenkern liefert dafür zu jedem Wert die Herleitung (Menge × Faktor × GWP, Quelle, Version, Teilsummen) |
| 2026-12-10 | Strom marktbasiert (O-11) | Lieferantenwert aus der Stromkennzeichnung des Vertrags; Herkunftsnachweise decken ihren Anteil; fehlt ein Wert, gilt der UBA-Standortwert als gekennzeichneter Ersatz |
| 2026-12-10 | Flugreisen (O-12) | Mit Höhenwirkung (RFI) in der Summe; CO2 × 1,7 (DESNZ), als eigene Zeile sichtbar, Faktor in der Konfiguration |
| 2026-12-10 | Demo-Anpassung Stahl | CO2-armer Stahl von Stahlwerk Nord zählt ab 2025 mit 0,7 t CO2e je t (fiktive EPD) als Beispiel einer Faktor-Anpassung |
| 2026-12-10 | Ergebnis-Speicherung | Freigegebene Läufe je Monat gespeichert, plus Schnappschuss aller benutzten Faktoren; Stundenwerte rechnet der Kern bei Bedarf identisch nach (AP5) |
| 2026-12-10 | Szenario-Methode (AP18) | Szenario-Jahr = Ist-Jahr 2026 aus dem Rechenkern + Änderung je Maßnahme (Menge × Faktor des Ist-Jahres) + gekennzeichnete Annahmen; alles andere bleibt auf Stand 2026; jede Zahl mit Rechenweg |
| 2026-12-10 | Maßnahmen-Format (AP18) | Einheitliche Effekte je Datenstrom: relativ (%), absolut (Menge/Jahr) oder Lieferantenanteil; laufende Kosten ohne Energie und CO2-Preis, die folgen aus den Effekten |
| 2026-12-10 | Hybrid-Härteofen Demo (AP18) | Strombedarf von 5,2 auf 3,4 GWh korrigiert (60 % des Ofengases, Wirkungsgrad Gas 55 %, elektrisch 90 %) |
| 2026-12-10 | Strommix im Szenario (O-14) | Standortbasierter Netzstrom-Faktor bleibt 2027–2030 konstant (Wert 2026); im Präsentationsmodus zeigt ein Regler einen sinkenden Faktor, klar als Annahme markiert |
| 2026-12-10 | CO2-Preis-Regler (O-15) | Regler setzt den Markt-CO2-Preis auf Brennstoffe ab 2027 (2027 BEHG, ab 2028 ETS 2); interner Preis 150 €/t bleibt fest als Schattenpreis daneben |
| 2026-12-10 | Schaltbare Maßnahmen (O-16) | Geplante und umgesetzte Maßnahmen sind schaltbar; eine umgesetzte ausschalten zeigt „Was wäre ohne?“ ab 2027 |
| 2026-12-10 | Ziel-Lücke Scope 1+2 (O-17) | Lücke von Plan 2030 ehrlich zeigen; drei schaltbare Zusatzmaßnahmen (Szenario „Plan 2030 plus“) schließen sie live |
| 2026-12-10 | Heizwerte (O-13) | Standardwerte der EBeV 2030, Anlage 2, Teil 4 (Diesel, Benzin, Flüssiggas, Erdgas Hi/Hs 0,903) für BAFA-Umrechnung und Energie-Kennzahl VS B3 |
| 2026-12-10 | Euro-Ansicht (AP9) | Hauptwert sind echte Kosten (Energie, Netz, Brennstoff, CO2-Abgabe); darunter klar markiert der interne CO2-Preis (150 €/t) als Schattenwert, so hat auch Scope 3 einen Euro-Wert (Davids Wahl) |
| 2026-12-10 | Daten in der App (AP9) | Die App liest einen Schnappschuss der Datenbank (`app/src/data/demo-data.json`, erzeugt mit `db/tools/export-app-data.mjs`) und rechnet Herleitungen und Szenarien selbst mit dem Rechenkern. Ein Test prüft, dass der Schnappschuss zur Datenbank passt. Direkter Datenbankzugriff kommt mit Echtdaten (Phase 3) |
| 2026-12-10 | Kosten-Zuordnung (AP9) | Kosten einer Quelle zählen nur in ihrer eigenen Kategorie (z. B. Härteofen in Scope 1, nicht zusätzlich in Scope 3 Kat. 3), damit nichts doppelt zählt; PV-Einspeiseerlös erscheint in der Euro-Ansicht als eigene Zeile unter Gesamt |
| 2026-12-10 | Werte an Anlagen (AP9) | Ein Wert an einer Anlage im 3D-Werk zählt alle Scopes dieser Anlage zusammen (inkl. Vorkette, z. B. Härteofen = Scope 1 + Scope 3 Kat. 3); die Aufteilung nach Scope zeigt der Drilldown (Davids Wahl) |
| 2026-12-10 | Faktor-Bibliothek sichtbar (AP17) | Alle am Kiosk sehen die Bibliothek (Quellen, Versionen, Verwendung); Anpassen nur im Präsentationsmodus (Davids Wahl) |
| 2026-12-10 | Faktor-Anpassung am Kiosk (AP17) | Anpassungen aus der App bleiben dauerhaft auf dem Kiosk gespeichert (mit Protokoll), die Zahlen rechnen sofort neu; im Präsentationsmodus setzt ein Knopf alles auf den Demo-Stand zurück. Werte aus der Firmendatenbank bleiben unberührt (Davids Wahl) |
| 2026-12-10 | Freigabe von Anpassungen (AP17) | Vier-Augen-Prinzip: eine Person legt den Entwurf mit Grund an, eine andere gibt mit ihrem Namen frei; erst dann wirkt der Wert. Ohne Anmeldung sind Namen nur Text, echte Anmeldung kommt mit Echtdaten (Davids Wahl) |
| 2026-12-10 | Wirkung von Kiosk-Anpassungen (AP17) | Eine Anpassung in der App gilt ab dem jüngsten Berichtsjahr (Demo: 2026); Vorjahre bleiben beim freigegebenen Stand. Ändern heißt: zurückziehen (mit Grund) und neu anlegen |
| 2026-12-10 | Neuberechnung ohne Rohdaten (AP17) | Der Rechenkern rechnet nach einer Faktor-Änderung aus den gespeicherten Monatsmengen je Zuordnung und Lieferant neu (`recalculateFactors`); ein Test zeigt, dass das Ergebnis der vollen Rechnung auf allen Stundenwerten entspricht |
| 2026-12-10 | Kernaussagen Ruhezustand (AP10) | Fünf Stationen mit live gerechneten Zahlen: Gesamtbilanz, Scope-3-Anteil, Anteil des Härteofens an Scope 1+2, Veränderung seit 2023, Ziel 2030 samt dem, was Plan 2030 bisher schafft (Lücke offen gezeigt, Davids Wahl). „PV deckt x % des Stroms“ entfällt, weil der App-Schnappschuss keine PV-Mengen enthält |
| 2026-12-10 | Dächer (AP10) | Dächer fahren automatisch weg, sobald eine Anlage im Gebäude hervorgehoben ist (Anlage oder ganzer Scope); Dachtechnik geht mit (Klimageräte), Abluft wird auf Dachhöhe abgeschnitten. Kein eigener Schalter |
| 2026-12-10 | Kamera neben dem Panel (AP10) | Ist das Panel offen, verschiebt die Kamera die Bildmitte in den freien linken Teil (View-Offset, 40 % der Breite) und blickt steil von Süden auf die Anlage; Beschriftungen hinter dem Panel oder unter der Kopfleiste werden ausgeblendet |
| 2026-12-10 | Leerlauf (AP10) | Rücksprung in den Ruhezustand nach 90 s (Wert aus `app/src/config.ts`); der UX-Entwurf nannte 60 s |
| 2026-12-10 | Rundgang-Korrekturen (David: alle Befunde beheben) | Euro-Ansicht zeigt bei fehlenden Kostendaten "keine Kostendaten" statt 0 € (z. B. Scope 3, eingekaufte Waren), bei Vorkette Energie "in Scope 1 und 2 enthalten"; Werte, die Emissionen erhöhen, mit Plus und Hinweis (Hybrid-Härteofen); Zielkurve erklärt einen Anstieg; Ökostrom-Hinweis "wirkt nur marktbasiert"; Gesamt nennt Positionen ohne Faktor; Kategorie mit nur einem Teil öffnet diesen direkt; Beschriftungen ohne Platz nach oben hängen unter dem Punkt (Lieferanten in der Übersicht sichtbar) |
| 2026-12-10 | Beschriftung im Ruhezustand (David) | Während der Kamerafahrt bleiben die wichtigsten Orte beschriftet (Härteofen, Strom Hauptwerk, Logistiklager, Stahlwerk, Aluminiumhütte, Kunden); Wert wechselt ruhig alle 6 s zwischen t CO₂e und Euro (ohne Kostendaten: interner CO₂-Preis, als "intern" markiert). Auswahl in `LABEL_SETS.attract` |
| 2026-12-10 | Scope-3-Kosten in den Demo-Daten (Davids Wahl) | Fiktive, plausible Preise je Menge: Materialeinkauf (Stahl, Aluminium, Lack, Verpackung je t), Fracht je tkm, Reisekosten je km/pkm, Entsorgung je t, Schrotterlös je t (Erlös). Pendeln und Lebensende verkaufter Produkte haben keine Firmenkosten ("keine Kostendaten"). Szenario-Kosten bleiben Energie und CO₂-Preis. Neue Preisarten per Migration 0005 |
| 2026-12-10 | Scope-3-Kategorie folgt der Quelle | Ein Scope-3-Faktor zählt in der Kategorie seiner Quelle: derselbe Lkw-Faktor ist Kat. 4 bei der Anlieferung und Kat. 9 bei der Auslieferung (vorher stand die Auslieferung fälschlich in Kat. 4). Vorkette bleibt Kat. 3. Kosten einer Quelle ohne Faktor (Lack) stehen trotzdem in ihrer Kategorie |
| 2026-12-10 | Kiosk-Test auf Davids PC (AP11) | Nur testen und messen; Windows bleibt unverändert. Autostart, Absturzschutz und Windows-Sperren liegen als Skripte in `tools/kiosk/` und laufen erst auf dem Kiosk-Rechner (Davids Wahl A) |
| 2026-12-10 | Testbildschirm (AP11) | Beim Testen öffnet der Kiosk nur auf Davids Bildschirm 2 (`SD_KIOSK_DISPLAY=2`, Davids Wunsch) |
| 2026-12-10 | Absturzschutz (AP11) | Watchdog-Skript startet die App nach jedem Ende neu; eine hängende Seite (30 s ohne Lebenszeichen) beendet die App, damit der Watchdog neu startet. Nur der Wartungs-Ausgang (Code 10) beendet den Watchdog |
| 2026-12-10 | Wartungs-Ausgang (AP11) | In der Service-Anzeige (5× oben links): „Kiosk beenden“ mit Rückfrage; die Service-Anzeige schließt beim Rücksprung nach 90 s |
| 2026-12-13 | Ablage der Updates (AP19) | Installer und `latest.json` liegen in einem zweiten, öffentlichen Repo `sustainability-demonstrator-releases`; der Code bleibt privat. Ein Schlüssel in der App für das private Repo wäre auslesbar gewesen (Davids Wahl) |
| 2026-12-13 | Windows-Signierung (AP19) | Vorerst kein Authenticode-Zertifikat: kostenlos, Windows warnt einmal bei der Erstinstallation. Updates sind über die Updater-Signatur trotzdem gegen Fälschung geschützt. Nachrüstbar (Davids Wahl) |
| 2026-12-13 | Update-Schlüssel (AP19) | Der Signierschlüssel wird einmalig in GitHub Actions erzeugt und nur als Secret gespeichert; der Workflow verweigert einen zweiten Lauf, weil installierte Kiosks nur dem ersten Schlüssel vertrauen |
| 2026-12-13 | Versionsnummer (AP19) | Release-Builds heißen `0.1.<Laufnummer>` und steigen automatisch; lokale Builds bleiben `0.1.0` ohne Updater |
| 2026-12-14 | Update und Watchdog (AP19) | Für ein Update beendet sich die App mit Code 0, der Installer startet sie danach selbst neu. Der Watchdog wartet nach Code 0 bis zu 3 Minuten auf diese neue App und übernimmt sie, statt eine zweite zu starten |
| 2026-12-15 | Erste Versionen (AP19) | Release-Bau läuft: 0.1.6 war ohne 3D-Modell (LFS-Zeiger, weißes Bild), 0.1.7 mit Modell läuft auf Davids PC. Release-Token läuft am 13.01.2027 ab und muss dann neu ins Secret `RELEASES_TOKEN` (am 16.12.2026 ersetzt, siehe unten) |
| 2026-12-16 | Update-Zeitpunkt (O-19, AP19) | Die App sucht beim Start still nach Updates; installiert wird nur per Knopf im Präsentationsmodus (unten rechts) oder im Wartungsmenü (oben links). Nie automatisch, damit keine Vorführung unterbrochen wird (Davids Wahl). Live-Test 0.1.9 → 0.1.10 per Knopf bestanden |
| 2026-12-16 | Release-Token erneuert (AP19) | Token am 16.12.2026 mit 1 Jahr Laufzeit neu erzeugt und in `RELEASES_TOKEN` eingetragen; läuft um den 16.12.2027 ab. Rechte: beide Repos, Contents, Secrets und Variables jeweils Lesen und Schreiben |
| 2026-12-16 | Start auf dem Testrechner (David) | Desktop-Verknüpfung „Demonstrator auf Bildschirm 2“ startet die installierte App (Updates per Knopf, AP19) statt selbst zu bauen. Nie auf dem Hauptbildschirm: Windows tauscht die Nummern der zwei gleichen Monitore, darum zählt „nicht Hauptbildschirm“ mehr als die Nummer |

## Offene Punkte

| Nr. | Frage | Wann zu klären | Auswirkung |
| --- | --- | --- | --- |
| O-10 | Kostenlose Faktoren für Lacke und gefährliche Abfälle (ProBas; BAFA-Ressourcentabelle hätte Lack, ist aber nur Förderwert) | ProBas-Nachtrag | Scope 3 Kat. 1 und 5 unvollständig |
| O-18 | Bildschirmtastatur für die Faktor-Eingabe (AP17): Windows-Touch-Tastatur oder eigene Tastatur in der App | vor Merge AP17 bzw. Test auf Zielhardware | Eingabe am Kiosk ohne Hardware-Tastatur |

Ist ein Punkt geklärt, wandert er als Entscheidung in die Tabelle oben.
