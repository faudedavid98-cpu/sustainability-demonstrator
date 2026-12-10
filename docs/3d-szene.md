# 3D-Szene des Musterwerks (AP7)

Stand: 2026-12-10. Grundlage: Layout A und Lieferwege aus [ux-design.md](ux-design.md), Anlagen aus [fachkonzept.md](fachkonzept.md), Objektnamen aus den Demo-Daten (`db/demo/plant.mjs`, AP6).

## Was entsteht

- `assets/3d/plant.glb`: das Werk als ein glTF-Modell, stilisiert im Look der AP2-Entwürfe. Über Git LFS.
- `assets/3d/plant.manifest.json`: Ankerpunkte für Beschriftungen, Kamerapunkt je Anlage, Lieferwege als Punktlisten, fünf Stationen für die Kamerafahrt im Ruhezustand.
- `tools/scene/build-plant.mjs`: das Skript, das beides erzeugt. Neu erzeugen mit `npm run scene:build`.

Das Modell wird komplett per Programm gebaut. Es gibt keine Blender-Quelldatei und keine fremden Modelle, also keine Lizenzfragen. Einzelne Hingucker können später in Blender nachgebaut und gleichnamig ersetzt werden.

## Inhalt der Szene

Maßstab: 1 Einheit = 10 m.

| Bereich | Objekt (Knotenname) | Scope |
| --- | --- | --- |
| Härterei | `hardening_furnace` (Schornstein, glühende Ofenöffnung) | 1 |
| Erdgas-Übergabe | `gas_station` | 1 |
| Heizhaus | `boiler_house` | 1 |
| Notstrom | `emergency_generator` | 1 |
| Klimageräte | `ac_units` | 1 |
| Fuhrpark | `fleet` mit `fleet_cars`, `fleet_vans`, `forklifts` | 1 |
| Trafostation | `transformer` | 2 |
| Halle innen | `cnc_line`, `compressors`, `extraction` | 2 |
| Lackiererei | `paint_line` | 2 |
| Ladepark mit Solar-Carport | `charging_park` | 2 |
| Wärmepumpe (ab 2026) | `heat_pump` | 2 |
| Lager | `warehouse` | 1 und 2 |
| PV-Dach | `roof_pv` | Erzeugung |
| Wareneingang, Lkw, Abfall, Parkplatz | `goods_in`, `trucks_in`, `trucks_out`, `waste_yard`, `car_park` | 3 |
| Szenenrand | `supplier_steel`, `supplier_aluminium`, `customers`, `commuting_town` | 3 |
| Lieferwege | `route_steel`, `route_aluminium`, `route_customers`, `route_commuting` | 3 |

Das Hallendach (`hall_roof`, mit PV) ist ein eigener Knoten. Die App kann es ausblenden und zeigt dann die Maschinen in der Halle. Die Lieferwege haben eine Längenkoordinate, damit AP10 darauf fließende Punkte animieren kann.

## Leistungsbudget (4K, 60 fps)

| Größe | Budget | Ist |
| --- | --- | --- |
| Dateigröße Modell | unter 5 MB | ca. 130 KB |
| Dreiecke | unter 300.000 | ca. 11.000 |
| Zeichenaufrufe | unter 150 | 58 |
| Texturen | keine im Grundmodell | keine |
| Schatten | eine Lichtquelle, 2048er Schattenkarte | so umgesetzt |

Techniken: Meshopt-Kompression, gleiche Objekte (Bäume, Autos, Ladesäulen, PV-Module) als GPU-Instanzen, gleiche Materialien zusammengefasst. Bei so wenig Geometrie braucht es keine Detailstufen (LOD). Gemessen wird die echte Bildrate auf der Zielhardware in AP11; die Werte oben kommen aus dem Build-Skript.

## Übergabe an AP10

- Objekt finden: `scene.getObjectByName('hardening_furnace')`, Zuordnung zu Daten über `extras.source`.
- Beschriftung und Kamerafahrt: Punkte aus `plant.manifest.json` (`anchors`, `attract`).
- Wärmepumpe nur ab Jahr 2026 zeigen (`extras.activeFrom`).
