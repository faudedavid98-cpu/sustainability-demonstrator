# App (Tauri 2 + React + React Three Fiber)

Kiosk-Anwendung für Windows. Stand AP9: Dashboard, Drilldown, Info-Buttons und Szenarien mit echten Berechnungen. Bedienung und Aufbau: [docs/dashboard.md](../docs/dashboard.md).

## Was drin ist

- **Kiosk-Rahmen:** Vollbild ohne Fensterrahmen, immer im Vordergrund, kein Zoom, kein Kontextmenü, keine Textauswahl, Browser-Tastenkürzel gesperrt.
- **Rückkehr zum Start** nach 90 s ohne Berührung (Wert in `src/config.ts`).
- **Drilldown:** Ebenen-Stapel mit Brotkrumen, Start- und Zurück-Knopf, Übergänge 300 ms; Inhalte aus dem Rechenkern (AP9).
- **Zweisprachig Deutsch/Englisch:** Umschalter oben rechts, alle Texte in `src/i18n/de.ts` und `en.ts` (ein Test prüft, dass beide Dateien dieselben Texte haben). Nach Inaktivität zurück auf Deutsch.
- **Besucher- und Präsentationsmodus:** Präsentationsmodus per versteckter Geste (3× schnell unten rechts tippen), kein sichtbarer Schalter.
- **3D-Werk** aus AP7 mit Werten an den Anlagen (Kamerafahrten und Hervorhebungen folgen in AP10).
- **Bildratenmessung:** 5× schnell oben links in die Ecke tippen blendet die Anzeige ein oder aus (fps, schlechtester Frame, Anteil langsamer Frames, Auflösung). In der Entwicklung ist sie an.
- **4K-Auslegung:** Alle Größen skalieren mit der Bildschirmbreite, Touch-Ziele mindestens 4,5 rem (72 px bei Full HD, 144 px bei 4K). Die Pixeldichte der 3D-Szene ist auf 1,5 begrenzt.

## Starten

Voraussetzungen unter Windows: Node.js 22, Rust (rustup), Microsoft C++ Build Tools. WebView2 ist in Windows 10/11 enthalten.

```
npm install          # im Repo-Hauptordner
npm run dev          # nur Browser, http://localhost:1420
npm run tauri:dev    # als Desktop-Fenster (mit Rahmen)
npm run tauri:build  # Windows-Installer (Vollbild-Kiosk)
npm test             # Tests für Rechenkern und App
```

Der Windows-Installer lässt sich auch in GitHub Actions bauen: am Pull Request das Label `windows-build` setzen oder den Workflow „CI“ manuell starten und „Windows-Installer bauen“ anhaken. Die .exe liegt danach unter den Artefakten des Laufs.

Nach jedem Merge auf `main` baut der Workflow „Release“ eine Version mit Selbst-Update und legt sie ins öffentliche Release-Repo. Einrichtung und Ablauf: [docs/updates.md](../docs/updates.md).

## Kiosk-Betrieb (AP11)

Alt+F4-Sperre, Neustart bei hängender Seite, Wartungs-Ausgang, Wahl des Bildschirms sowie Skripte für Autostart, Watchdog und Windows-Sperren: [docs/kiosk.md](../docs/kiosk.md).
