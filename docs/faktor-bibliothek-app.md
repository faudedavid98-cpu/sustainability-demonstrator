# Faktor-Bibliothek in der App (AP17)

Stand: 2026-12-10. Code: [app/src/library/](../app/src/library/), Rechenkern: `recalculateFactors` und `factorVersions` in [packages/core](../packages/core/src/).

## Kurz erklärt

- Oben in der Leiste öffnet **Faktoren** die Bibliothek. Links stehen alle Faktoren (Suche, Filter Scope 1/2/3, Angepasst, Förderung), rechts der gewählte Faktor: Wert im jüngsten Jahr, Verwendung je Quelle, alle veröffentlichten Versionen (UBA, DESNZ als UK-Wert, BAFA nur Maßnahmen-Rechner), Anpassungen und Protokoll.
- Jede Rechenzeile im Drilldown und im Info-Fenster hat den Link **Faktor in der Bibliothek**.
- Im **Präsentationsmodus** zusätzlich: Einzelgase mit GWP, Fundstelle in der Quelle, **Neue Anpassung**, Freigeben, Zurückziehen und **Auf Demo-Stand zurücksetzen**.

## Ablauf einer Anpassung

1. Person A legt einen Entwurf an: neuer Wert (kg CO2e je Einheit), für alle oder einen Lieferanten, Grund (Pflicht), Nachweis, Name.
2. Der Entwurf zeigt seine Wirkung auf das jüngste Jahr (vom Rechenkern gerechnet), zählt aber noch nicht.
3. Person B gibt mit ihrem Namen frei. Gleicher Name wird abgelehnt (Vier-Augen-Prinzip).
4. Ab dann rechnet die App das jüngste Jahr, die Szenarien und den Zielpfad mit dem neuen Wert. Vorjahre bleiben eingefroren.
5. Ändern geht nur über Zurückziehen (mit Grund) und neu anlegen. Der veröffentlichte Wert bleibt immer erhalten.

Anpassungen und Protokoll liegen im Speicher des Kiosk-Browsers (WebView2) und überstehen einen Neustart. Anpassungen aus der Firmendatenbank (z. B. Demo-Stahl Stahlwerk Nord) werden nur angezeigt; geändert werden sie dort.

## Technik

- Der App-Schnappschuss (Version 2) enthält jetzt die ganze Bibliothek: alle Sätze, Faktoren, Codes, Anpassungen mit Status und Lieferanten je Datenstrom.
- Der Schnappschuss hat keine Stundenwerte. Deshalb merkt sich jede Emissionszeile des Rechenkerns (Engine 0.6.0) ihre Zuordnung und ihren Lieferanten. `recalculateFactors` rechnet daraus mit neuen Faktoren dieselben Schritte wie `calculateYear` (Faktorwahl, Höhenwirkung, marktbasierter Strom mit Herkunftsnachweisen und Ersatzwert, CO2-Preise). Mengenkosten bleiben, weil sie nicht vom Faktor abhängen.
- Tests: `packages/core/src/recalculate.test.ts` (gleich wie volle Rechnung, auch Lieferant, Gas, Strom, Flug), `db/tests/export-app-data.test.mjs` (Demo-Werk 2026 mit allen Stundenwerten), `app/src/library/*.test.ts` (Vier-Augen, Zurückziehen, Speicher, Vorjahre eingefroren).

## Grenzen

- Kein Login: Namen sind freier Text. Echte Anmeldung kommt mit Echtdaten.
- Texteingabe braucht am Kiosk eine Bildschirmtastatur (Windows-Touch-Tastatur, Einrichtung in AP11).
- Neue Faktoren oder Versionen kommen weiter nur über den Import (AP4), nicht über die App.
