# UX und Design (AP2)

Stand: 2026-12-10. Grundlage: [fachkonzept.md](fachkonzept.md), Entscheidungen in [entscheidungen.md](entscheidungen.md). Design ist ein neutraler Platzhalter; Davids Firmen-CD (Logo, Farben, Schrift) wird später über die Design-Tokens eingesetzt, ohne Bildschirme umzubauen.

Klickbarer Prototyp: [ux/prototyp.html](ux/prototyp.html) (im Browser öffnen; Präsentationsmodus: dreimal schnell unten rechts tippen). Werte und Faktoren sind Platzhalter.

Entwürfe (4K, Werte fiktiv):

| Bildschirm | Bild |
| --- | --- |
| Übersicht | ![Übersicht](ux/01-uebersicht.jpg) |
| Drilldown Anlage | ![Drilldown](ux/02-drilldown-anlage.jpg) |
| Szenarien (Präsentationsmodus) | ![Szenarien](ux/03-praesentation-szenarien.jpg) |
| Ruhezustand | ![Ruhezustand](ux/04-ruhezustand.jpg) |

## 1. Grundprinzipien

1. **Das Werk ist die Navigation.** Das 3D-Werk füllt den Bildschirm; jede Anlage ist antippbar und trägt ihren Wert (Layout A).
2. **Überall eine Ebene tiefer.** Jede Zahl ist antippbar und führt zu ihrer Herleitung: Gesamt → Scope → Quelle → Rechenweg (Menge × Faktor, Quelle des Faktors).
3. **Scope 3 sichtbar machen.** Lieferanten, Kunden und Pendelwege liegen am Szenenrand und führen über leuchtende Wege ins Werk.
4. **Eine Person bedient.** Weitere Berührungen werden abgefangen (siehe Abschnitt 5).
5. **Aus 3 m lesbar.** Kernzahlen mindestens 4 % der Bildschirmhöhe, Fließtext mindestens 1,6 %.
6. **Die KI rechnet nie.** Alle Zahlen kommen aus dem Rechenkern (AP5); jede Zahl zeigt Datenqualität (gemessen, berechnet, geschätzt).

## 2. Modi

| | Besuchermodus (Messe) | Präsentationsmodus (Kundentermin) |
| --- | --- | --- |
| Start | Ruhezustand mit Kamerafahrt, Berührung startet | direkt Übersicht |
| Wechsel | Standard nach Neustart und nach Leerlauf | versteckte Geste: mehrfach in eine Ecke tippen |
| Tiefe | Übersicht → Scope → Anlage mit Rechenweg in einfacher Form | zusätzlich Faktorquelle mit Version, Datenqualität, Scope 2 standort- und marktbasiert |
| Szenarien | Maßnahme pro Anlage als Hinweis | Szenarien-Bildschirm: Maßnahmen an/aus, Regler CO2-Preis, Zielpfad und Kosten live |
| Leerlauf | nach 60 s zurück in den Ruhezustand | kein automatischer Rücksprung |
| Kennzeichnung | keine | Schild „Präsentationsmodus“ oben rechts |

## 3. Bildschirmabläufe

```mermaid
flowchart TD
  R[Ruhezustand: Kamerafahrt mit Kernaussagen] -->|Berührung| U[Übersicht: Werk + Scope-Leiste]
  U -->|Anlage antippen| A[Anlage: Wert, Rechenweg, Verlauf, Maßnahme]
  U -->|Scope-Kachel antippen| S[Scope: alle Quellen dieses Scopes, Werk hebt sie hervor]
  S -->|Quelle antippen| A
  U -->|Lieferweg antippen| K[Scope-3-Kategorie: Menge, Methode, Faktor]
  A -->|Maßnahme| M[Maßnahme: Einsparung, Investition, Amortisation]
  U -->|nur Präsentationsmodus| SZ[Szenarien 2030]
  M -->|nur Präsentationsmodus| SZ
  A -->|nur Präsentationsmodus| F[Faktorquelle, Datenqualität]
  U & A & S & K & M -->|60 s Leerlauf, Besuchermodus| R
```

Immer sichtbar: Brotkrumen-Pfad (zurück auf jede Ebene), Zurück-Taste unten links, Jahr (2023–2026), Einheit (CO2e oder Euro), Sprache (DE/EN). Ein Wechsel von Jahr oder Einheit lässt die Ebene stehen und animiert nur die Zahlen.

Ruhezustand: Kamerafahrt von ca. 60 s mit 5 Stationen, je Station eine große Aussage, z. B. „78 % der Emissionen entstehen außerhalb des Werks“, „Der Härteofen ist die größte Quelle im Werk“, „−18 % seit 2023“, „PV deckt 34 % des Stroms“, „Bis 2030: −42 %“. Texte kommen aus den Sprachdateien, Zahlen aus dem Rechenkern.

## 4. Design-Tokens

Datei: [ux/design-tokens.json](ux/design-tokens.json). Alle Farben, Schriften, Abstände und Zeiten werden nur über Tokens verwendet. Das Firmen-CD ersetzt die Werte unter `brand`; Scope-Farben bleiben farbenblind-tauglich und werden nur bei Bedarf angepasst.

Größen skalieren mit der Bildschirmbreite (1 rem = 1/120 der Breite, wie im App-Grundgerüst AP8). Mindestgröße für Tippflächen: 4,5 rem (144 px bei 4K, ca. 2,2 cm auf 65 Zoll).

## 5. Touch und Störungen

- Eine aktive Bedienung: Die erste Berührung gehört der Bedienung. Weitere Finger mehr als 25 % der Bildschirmbreite entfernt werden ignoriert, bis alle Finger losgelassen haben.
- Zwei Finger nah beieinander: Zoomen und Drehen im 3D-Werk, begrenzt auf sinnvolle Blickwinkel.
- Kein Doppeltipp, kein langes Drücken, keine Wischgesten am Rand (Windows-Gesten sind im Kiosk gesperrt, AP8).
- Jede Berührung zeigt sofort (unter 100 ms) einen Ring an der Fingerposition.

## 6. Animationsprinzipien

| Bewegung | Dauer | Kurve |
| --- | --- | --- |
| Rückmeldung auf Berührung (Ring, Taste) | 120 ms | ease-out |
| Panel ein- und ausblenden | 320 ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` |
| Zahlen zählen beim Wechsel von Jahr oder Einheit | 600 ms | ease-out |
| Kamerafahrt zu einer Anlage | 900 ms | ease-in-out |
| Ruhezustand, Station zu Station | 8–12 s | linear mit weichen Enden |

Regeln: Bewegung erklärt immer, woher etwas kommt (Panel gleitet von der Anlage aus, Kamera fährt zur angetippten Stelle). Nie zwei große Bewegungen gleichzeitig. Animiert werden nur Position, Deckkraft und Größe, damit 60 fps bei 4K halten. Eingaben während einer Animation brechen sie ab und gehen sofort zum neuen Ziel.

## 7. Offen für spätere Schritte

- Firmen-CD von David (Logo, Farben, Schrift) einsetzen.
- Hell oder dunkel: Entwürfe sind dunkel; Wirkung in einer hellen Messehalle auf dem Zielbildschirm prüfen (AP11).
