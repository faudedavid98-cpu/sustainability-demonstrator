# Automatische Updates (AP19)

Der Kiosk-PC holt neue Versionen selbst. So läuft es:

1. Ein Pull Request wird auf `main` gemergt.
2. GitHub Actions (Workflow „Release“) baut den Windows-Installer, signiert ihn mit dem Updater-Schlüssel und legt ihn als neue Version ins **öffentliche** Repo `sustainability-demonstrator-releases`. Der Code bleibt im privaten Repo. Versionsnummer: `0.1.<Laufnummer>`, steigt bei jedem Lauf.
3. Die App prüft beim Start still, ob es eine neuere Version gibt (höchstens 15 s, ohne Internet passiert nichts).
4. Im Präsentationsmodus (3× unten rechts tippen) und im Wartungsmenü (5× oben links) steht die laufende Version. Gibt es ein Update, erscheint der Knopf „Update auf … installieren“. Erst der Knopf lädt und installiert; die App startet danach neu (etwa eine Minute). Besucher sehen davon nichts.

Lokale Builds (`npm run tauri:build`) enthalten keinen Updater und bleiben wie bisher.

## Wichtig: welche Datei starten

Die Datei unter `app\src-tauri\target\release\` ist nur ein lokales Bau-Ergebnis und wird **nie** von selbst aktuell. Für Updates die App einmal mit dem Installer aus dem Release-Repo installieren und danach über Startmenü oder Desktop-Symbol starten.

## Einmalige Einrichtung (David, etwa 10 Minuten, nur Klicks)

1. **Öffentliches Repo anlegen:** github.com → „New repository“ → Name `sustainability-demonstrator-releases`, **Public**, Haken bei „Add a README“.
2. **Zugangsschlüssel anlegen:** github.com → Profilbild → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → „Generate new token“.
   - Name: `releases`, Ablauf: 1 Jahr (danach neu erzeugen und in Schritt 3 ersetzen). Aktueller Token läuft um den 16.12.2027 ab.
   - Repository access: „Only select repositories“ → beide Repos (`sustainability-demonstrator` und `sustainability-demonstrator-releases`).
   - Permissions → Repository: **Contents: Read and write**, **Secrets: Read and write**, **Variables: Read and write**.
   - Token kopieren.
3. **Token hinterlegen:** im privaten Repo → Settings → Secrets and variables → Actions → „New repository secret“ → Name `RELEASES_TOKEN`, Wert = Token.
4. **Schlüssel erzeugen lassen:** im privaten Repo → Actions → „Updater einrichten (einmalig)“ → „Run workflow“. Der Lauf legt den Signierschlüssel als Secret ab; niemand sieht ihn.
5. **Erste Version bauen:** Actions → „Release“ → „Run workflow“ (oder nächster Merge). Danach im Release-Repo unter „Releases“ die `…-setup.exe` herunterladen und auf dem Kiosk-PC installieren. Windows warnt einmal, weil der Installer kein Windows-Zertifikat hat: „Weitere Informationen“ → „Trotzdem ausführen“.

Ohne Einrichtung überspringt der Release-Workflow sich still, nichts schlägt fehl.

## Gut zu wissen

- **3D-Modell über Git LFS.** `assets/3d/*.glb` liegt in Git LFS. Der Release-Workflow lädt es mit (`lfs: true`) und bricht ab, wenn nur der LFS-Zeiger da ist. Version 0.1.6 war ohne Modell gebaut: weißes Bild, dann Neustart durch die Hänger-Erkennung (behoben ab 0.1.7).
- **Schlüssel nicht neu erzeugen.** Installierte Kiosks vertrauen nur dem ersten Schlüssel. Der Einrichtungs-Workflow verweigert deshalb einen zweiten Lauf. Geht der Schlüssel doch verloren: neuen erzeugen (Variable `TAURI_UPDATER_PUBKEY` löschen, Workflow erneut starten) und den Kiosk einmal von Hand neu installieren.
- **Öffentlich ist nur der Installer.** Er enthält die App mit fiktiven Demo-Daten und das ubineum-Logo. Wer den Link kennt, kann ihn herunterladen. Sobald echte Firmendaten in die App kommen, muss das neu bewertet werden.
- **Kosten:** GitHub Free hat 12 USD Actions-Guthaben im Monat für private Repos; ein Windows-Lauf (ca. 15–20 min) kostet etwa 0,15–0,20 USD. Das reicht für rund 60–80 Releases im Monat.
- **Windows-Zertifikat** (Authenticode) ist bewusst weggelassen (Entscheidung 2026-12-13). Die Updates selbst sind trotzdem gegen Fälschung geschützt, weil die App nur Dateien mit passender Updater-Signatur installiert.
- Technik: Rust-Feature `updater` (nur im Release-Build), Konfiguration aus `app/scripts/write-release-config.mjs`, Oberfläche in `app/src/update/`, Schalter in `app/src/config.ts` (`updateCheckOnStart`).
