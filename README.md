# Sustainability Demonstrator

Touch-Kiosk-Anwendung für großformatige Bildschirme, die den CO2-Fußabdruck eines Unternehmens nach Scope 1, 2 und 3 (GHG Protocol) samt Kosten darstellt, mit generischem Drilldown bis zum einzelnen Messwert und Emissionsfaktor. Das Datenmodell ist auf eine spätere vollständige ESRS-Berichterstattung (CSRD) ausgelegt.

## Status

App-Grundgerüst steht (AP8): Kiosk-Rahmen, Drilldown-Mechanik, 3D-Platzhalter, Bildratenmessung. Fachinhalte folgen. Starten: siehe [app/README.md](app/README.md).

## Dokumentation

- [Konzept](docs/konzept.md): Kurzfassung mit Entscheidungen. Das ausführliche, lebende Konzept liegt als Claude Doc vor (Link in `docs/konzept.md`).
- [Arbeitspakete](docs/arbeitspakete.md): AP0 bis AP16 mit Ergebnis, Abhängigkeiten und Phase.
- [Entscheidungen](docs/entscheidungen.md): Protokoll aller getroffenen Festlegungen und offenen Punkte.
- [Arbeitsregeln](docs/arbeitsregeln.md): Branches, Pull Requests, Freigaben, Sprache.
- [Demo-Daten](docs/demo-daten.md): Inhalt und Regeln der Demo-Datenbank (AP6).

## Geplanter Tech-Stack

- Tauri 2 (Windows, WebView2), React + TypeScript, React Three Fiber / Three.js
- 3D-Modelle aus Blender als glTF (Draco/meshopt, KTX2)
- Lokale Datenbank (SQLite), versionierte Emissionsfaktoren (UBA, BAFA, DESNZ, ProBas)
- Später: Datenimport (CSV/Excel, Zähler, Heizung, Ladesäulen via OCPP), KI-Assistent für Datenzuordnung und Rechtsmonitoring (nur Vorschläge mit Freigabe)

## Ordnerstruktur

```
app/            Tauri-/React-Anwendung (Oberfläche, Kiosk-Rahmen, 3D)
packages/core/  Rechenkern ohne Oberfläche, eigenständig testbar (ab AP5)
assets/3d/      Blender-Quelldateien und exportierte glTF-Modelle (ab AP7)
data/factors/   versionierte Emissionsfaktor-Sätze mit Quellenangabe (ab AP4)
data/demo/      Demo-Datensatz des Beispielunternehmens (ab AP6)
docs/           Konzept, Arbeitspakete, Entscheidungen, Arbeitsregeln
```

## Arbeitsweise

Jedes Arbeitspaket wird in einem eigenen Branch (`ap<nr>-<kurzname>`) bearbeitet und per Pull Request in `main` übernommen.
