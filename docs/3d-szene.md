# 3D-Szene des Musterwerks (AP7)

Stand: 2026-12-10. Grundlage: Layout A und Lieferwege aus [ux-design.md](ux-design.md), Anlagen aus [fachkonzept.md](fachkonzept.md), Objektnamen aus den Demo-Daten (`db/demo/plant.mjs`, AP6).

## Was entsteht

- `assets/3d/plant.glb`: das fertige Werk als ein glTF-Modell, heller Look im ubineum-CD. Kommt immer aus Blender. Über Git LFS.
- `assets/3d/plant.template.glb`: die Vorlage für Blender mit Grundaufbau, allen Objektnamen und ihren Zusatzdaten (`extras`). Über Git LFS.
- `assets/3d/plant.manifest.json`: Ankerpunkte für Beschriftungen, Kamerapunkt je Anlage, Lieferwege als Punktlisten, fünf Stationen für die Kamerafahrt im Ruhezustand, Messwerte des fertigen Modells.
- `tools/scene/build-plant.mjs`: erzeugt Vorlage und Manifest (`npm run scene:template`). Schreibt nie `plant.glb`.
- `tools/scene/check-plant.mjs`: prüft `plant.glb` gegen die Vorlage und schreibt die Messwerte ins Manifest (`npm run scene:check`). Läuft auch in `npm test` (übersprungen, wenn die LFS-Dateien fehlen).

Es gibt keine fremden Modelle, also keine Lizenzfragen. Die Blender-Quelle liegt außerhalb des Repos (Entscheidung 3D-Dateien) auf Davids Rechner unter `Dokumente\sustainability-demonstrator-blender\`: `plant.blend` und die Python-Skripte, die den Look aus der Vorlage aufbauen (`refine.py`, `refine_details.py`), dazu Licht und Kamera (`stage.py`), Export (`export.py`) und Vorschaubilder (`previews.py`). Das 4K-Gesamtbild liegt dort unter `render\plant_overview_4k.png`. Bitte den Ordner in die Cloud-Ablage sichern.

## Ablauf bei Änderungen

1. Layout, Namen oder Ankerpunkte ändern: im Skript, dann `npm run scene:template`.
2. In Blender die Vorlage importieren und den Look aufbauen. Benannte Gruppen behalten Namen, Lage und Zusatzdaten; Details hängen als Kinder darunter. Wiederholte Teile (Bäume, Autos, Lkw, Ladesäulen, PV-Module, Maschinen, Häuser) als verlinkte Duplikate.
3. Export als glTF Binary nach `assets/3d/plant.glb`: Y oben, Zusatzdaten an, GPU-Instanzen an, ohne Kamera und Licht.
4. Komprimieren: `npx @gltf-transform/cli@4.5.1 meshopt assets/3d/plant.glb assets/3d/plant.glb`.
5. `npm run scene:check` muss ohne Fehler durchlaufen.

Auf den Dächern darf nichts in der PV-Fläche stehen. Das Hallendach ist geteilt: zwei PV-Felder mit Wartungsgang im Westen, eine Technik-Zone (Abluft, Klimageräte, Dachluken) im Osten. Das Skript bricht ab, wenn ein PV-Modul Dachtechnik überschneidet; `refine_details.py` prüft dasselbe nach dem Aufbau in Blender.

## Look

Hell im ubineum-CD (siehe `docs/ux/design-tokens.json`): Gebäude weiß und hellgrau mit Fensterbändern, Pilastern, Toren und Vordächern; Grünflächen und Bäume in Grüntönen, Akzente in Lime `#91d624`; Lieferwege in Teal `#2bd4bd`; PV-Module dunkelblau mit Rahmen. Stilisiert, aber praxisnah: in der Halle Bearbeitungszentren, Drehmaschinen, Pressen, Roboter-Schweißzellen, Montagelinien mit Fließband und Mitarbeitenden, Hallenkräne, Gitterboxen und Staplerwege; im Lager Hochregale; in der Härterei eine Ofenlinie (Härteofen, Abschreckbad, Waschanlage, Anlassofen); in der Lackiererei Kabine, Trockner und Hängeförderer. Außen Laternen, Gasleitung, Fahnen, mehrere Baumarten. Flache Materialien ohne Texturen; Farben sitzen als Vertex-Farben auf einem gemeinsamen Material, dazu eigene Materialien nur für Glas, PV, Glut und Lieferwege. Die Scope-Farben bleiben für Hervorhebungen in der App frei.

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
| Lager (Hochregale innen) | `warehouse` | 1 und 2 |
| PV-Dach | `roof_pv` | Erzeugung |
| Wareneingang, Lkw, Abfall, Parkplatz | `goods_in`, `trucks_in`, `trucks_out`, `waste_yard`, `car_park` | 3 |
| Szenenrand | `supplier_steel`, `supplier_aluminium`, `customers`, `commuting_town` | 3 |
| Lieferwege | `route_steel`, `route_aluminium`, `route_customers`, `route_commuting` | 3 |

Die Dächer sind eigene Knoten, damit die App sie ausblenden und das Innere zeigen kann: `hall_roof` (mit `roof_pv`), `warehouse_roof`, `hardening_roof`, `paint_roof`. Dachtechnik in eigenen Gruppen (`ac_units`, Abluft in `extraction`, Abluftgerät in `paint_line`) bleibt dabei stehen; die App blendet sie bei Bedarf mit aus. Die Lieferwege haben eine Längenkoordinate, damit AP10 darauf fließende Punkte animieren kann.

## Leistungsbudget (4K, 60 fps)

| Größe | Budget | Ist |
| --- | --- | --- |
| Dateigröße Modell | unter 5 MB | ca. 440 KB |
| Dreiecke | unter 300.000 | ca. 67.000 |
| Zeichenaufrufe | unter 150 | 124 |
| Texturen | keine im Grundmodell | keine |
| Schatten | eine Lichtquelle, 2048er Schattenkarte | so umgesetzt |

Techniken: Meshopt-Kompression, gleiche Objekte (Bäume, Fahrzeuge, Maschinen, Regale, Paletten, Personen, Laternen, PV-Module) als GPU-Instanzen, je benannter Gruppe ein Netz mit Vertex-Farben. Die Zeichenaufrufe sind mit 124 von 150 die knappste Größe: weitere Objektarten möglichst als Teil eines vorhandenen Netzes anlegen. Bei so wenig Geometrie braucht es keine Detailstufen (LOD). Gemessen wird die echte Bildrate auf der Zielhardware in AP11; die Werte oben kommen aus `npm run scene:check`.

## In der App (AP10)

Code: `app/src/scene/` (Regeln in `focus.ts`, getestet in `focus.test.ts`), Ruhezustand in `app/src/attract/`.

- **Kamerafahrt:** Antippen einer Anlage fährt die Kamera in 900 ms (weich an- und auslaufend) hin. Blick steil von Süden, Abstand aus dem Kamerapunkt im Manifest. Ist das Panel rechts offen, rückt die Bildmitte per View-Offset in den freien linken Teil (40 % der Breite). Scope- und Kategorie-Ebenen zeigen alle betroffenen Objekte auf einmal. Neue Eingabe während der Fahrt: Kamera fährt von der aktuellen Lage direkt zum neuen Ziel.
- **Hervorhebung:** Objekte der Ebene bekommen ihre Scope-Farbe (S1 `#162f82`, S2 `#027ab6`, S3 `#2bd4bd`), die angetippte Anlage zusätzlich ein leichtes Pulsieren. Je Netz wird das Material einmal geklont; das geteilte Material bleibt unberührt.
- **Dächer:** fahren weg, sobald eine Anlage im Gebäude hervorgehoben ist. Klimageräte gehen mit, Abluft und Lackier-Abluftgerät werden auf Dachhöhe abgeschnitten (Clipping-Ebene).
- **Lieferwege:** Punkte fließen auf allen vier Wegen (ein instanziertes Netz, ein Zeichenaufruf); auf Scope-3-Ebenen schneller und größer.
- **Wärmepumpe:** nur ab Berichtsjahr 2026 sichtbar (`extras.activeFrom`).
- **Ruhezustand:** Start der App und nach 90 s ohne Berührung (nur Besuchermodus). Fünf Stationen aus dem Manifest, je 12 s (3,5 s Fahrt, dann langsames Kreisen), zusammen 60 s, in Schleife. Je Station eine Kernaussage, Zahlen live aus dem Rechenkern (`statements.ts`). Erste Berührung beendet ihn und wird nicht an das Werk weitergegeben.
- **Zwei-Finger-Geste:** Zwei Finger nah beieinander (höchstens 25 % der Breite auseinander) auf dem Werk drehen es um bis zu ±55° und zoomen zwischen 0,55× und 1,6× des Abstands der Ebene (`gesture.ts`). Finger weiter auseinander gelten als zwei Personen und werden ignoriert. Die nächste Ebene beginnt wieder mit ihrer eigenen Ansicht; eine Beschriftung unter einem Finger öffnet sich nicht. Am Entwicklungs-PC zoomt das Mausrad.
- **Beschriftungen:** hinter dem Panel und unter der Kopfleiste ausgeblendet; die geöffnete Anlage behält ihre Beschriftung.
- **Budget:** +1 Zeichenaufruf (Lieferweg-Punkte), sonst nur Farben, Deckkraft und Sichtbarkeit. Im Entwicklungsmodus liegt `window.__glInfo` (Zeichenaufrufe und Dreiecke des letzten Bilds) für Messungen in AP11 bereit.
