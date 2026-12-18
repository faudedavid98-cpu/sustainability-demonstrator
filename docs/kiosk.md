# Kiosk-Betrieb (AP11)

Wie der Demonstrator als Kiosk läuft, was geschützt ist und wie man ihn einrichtet.

## Schutz in der App

| Schutz | Wie |
| --- | --- |
| Vollbild, kein Rahmen, immer im Vordergrund | `app/src-tauri/tauri.conf.json` |
| Alt+F4 und Schließen gesperrt | Rust (`lib.rs`), nur im Release-Build |
| Kein Zoom, Rechtsklick, Textauswahl, Browser-Tasten | `app/src/kiosk/useKioskGuards.ts`, WebView-Argumente |
| Rücksprung in den Ruhezustand nach 90 s | `app/src/config.ts`; schließt auch die Service-Anzeige |
| Hängende oder abgestürzte Seite | Die Seite meldet sich alle 5 s. Bleibt die Meldung 30 s aus, beendet sich die App mit Code 3, der Watchdog startet sie neu |
| Wartungs-Ausgang | 5× schnell oben links tippen (Service-Anzeige), dann „Kiosk beenden“ und „Wirklich beenden?“. Die App endet mit Code 10, der Watchdog startet sie nicht neu |
| Update (AP19) | Für ein Update endet die App mit Code 0, der Installer startet die neue Version selbst. Der Watchdog wartet bis zu 3 Minuten darauf und übernimmt sie, statt eine zweite App zu starten. Siehe [updates.md](updates.md) |
| Bildschirm wählen | Umgebungsvariable `SD_KIOSK_DISPLAY` = Windows-Bildschirmnummer (z. B. `2`). Ohne sie startet die App auf dem Hauptbildschirm |

## Skripte für den Kiosk-Rechner (`tools/kiosk/`)

Nur auf dem eigenen Kiosk-Rechner ausführen, nicht auf einem Arbeitsrechner. Alle Skripte kennen `-WhatIf` (zeigt nur, was passieren würde).

| Skript | Zweck |
| --- | --- |
| `watchdog.ps1` | startet die App und nach jedem Ende neu (Schutz vor Dauerschleife: Wartezeit wächst bis 60 s). Protokoll: `%LOCALAPPDATA%\SustainabilityDemonstrator\watchdog.log` |
| `install-autostart.ps1` | Aufgabe in der Aufgabenplanung: Watchdog beim Anmelden des Kiosk-Kontos |
| `uninstall-autostart.ps1` | entfernt die Aufgabe |
| `lockdown.ps1` | Admin: kein Wischen vom Rand, keine Benachrichtigungen, kein Standby, Update-Neustart nur nachts, optional Windows-Taste aus (`-DisableWindowsKey`). `-Undo` setzt zurück |

Empfohlene Einrichtung: eigenes Windows-Konto für den Kiosk mit automatischer Anmeldung, App installieren (NSIS-Installer), `lockdown.ps1` als Admin, dann `install-autostart.ps1` im Kiosk-Konto, Neustart.

## Testrechner: Kiosk auf dem zweiten Bildschirm starten

`tools/kiosk/install-starter-shortcut.ps1` legt einmalig die Desktop-Verknüpfung „Demonstrator auf Bildschirm 2“ an. Sie startet über `start-kiosk.ps1` die installierte App; Updates kommen aus der App selbst, per Knopf ([updates.md](updates.md)).

- Gestartet wird nie auf dem Hauptbildschirm. Windows kann die Nummern zweier gleicher Monitore tauschen, darum gilt: Bildschirm 2, wenn er nicht der Hauptbildschirm ist, sonst der Bildschirm rechts davon. Ist nur der Hauptbildschirm da, startet nichts.
- Nach einem Update startet der Installer die App selbst neu. Das Skript läuft im Hintergrund mit und holt sie vom Hauptbildschirm zurück, falls sie dort landet (mit einem echten Update noch nicht geprüft).
- `start-kiosk.ps1 -WhatIf` zeigt nur App und Bildschirm. Windows wird sonst nicht verändert.

## Messung (Vortest 2026-12-10, Davids Laptop)

Intel Core Ultra 5 225U mit integrierter Grafik, Bildschirm 1920×1080, Release-Build in WebView2, Messung über 10 s mit `requestAnimationFrame`.

| Lage | Bildrate | langsame Frames (> 18,7 ms) |
| --- | --- | --- |
| Ruhezustand (Kamerafahrt), Full HD | 58 fps | 3 % |
| Übersicht nach Bedienung, Full HD | 54 fps | 11 % |
| Ruhezustand, 4K-Auflösung nachgestellt (3840×2160 Renderfläche) | 52–54 fps | 11–14 % |

Zeichenaufrufe je Frame: rund 220–230 (Modell 124 plus Schattenpass, Fließpunkte und Hervorhebungen). Das Budget von 150 in `docs/3d-szene.md` gilt für das Modell allein. Schon die integrierte Grafik erreicht fast 60 fps; mit der empfohlenen eigenen Grafikkarte sind 4K mit 60 fps zu erwarten (Einschätzung, nicht gemessen). Die Abnahme der Bildrate erfolgt auf der Zielhardware.

Die Service-Anzeige (5× oben links) zeigt fps, schlechtesten Frame, Anteil langsamer Frames, Auflösung und Zeichenaufrufe auch im Release-Build.

## Noch offen

- Test auf Zielhardware (65" 4K Touch): Bildrate, Gesten, Wischen vom Rand, Bildschirmtastatur.
- Bildschirmtastatur für die Faktor-Eingabe (AP17): siehe offener Punkt O-18 in `docs/entscheidungen.md`.
- Watchdog und Autostart sind nur als Skript geprüft (Syntax), nicht auf einem Kiosk-Rechner ausgeführt.
