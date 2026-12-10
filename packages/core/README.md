# @sustainability/core

Rechenkern des Demonstrators. Hier entsteht in AP5 die CO2e- und Kostenberechnung.

Regeln:

- Keine Abhängigkeit zu React, Three.js oder Tauri. Der Kern läuft auch ohne Oberfläche (Tests, späterer Import-Dienst).
- Nur reine, deterministische Funktionen: gleiche Eingabe, gleiches Ergebnis.
- Jede Rechenfunktion hat Tests (`*.test.ts`).

Stand AP8: nur das Paketgerüst und Einheiten-Umrechnung als Beispiel für den Testaufbau.
