# Szenarien, Zielpfad und Maßnahmen-Rechner (AP18)

Stand: 2026-12-10. Code: [packages/core/src/scenario.ts](../packages/core/src/scenario.ts), Rechenweg: [scenario-explain.ts](../packages/core/src/scenario-explain.ts), Datenbank-Anbindung: [db/tools/lib/scenario-input.mjs](../db/tools/lib/scenario-input.mjs), Ausgabe auf der Konsole: [db/tools/scenario.mjs](../db/tools/scenario.mjs).

## Kurz erklärt

1. Ein Szenario-Jahr (2027 bis 2030) ist immer: **Ist-Jahr 2026** (Ergebnis des Rechenkerns) **plus die Änderung jeder eingeschalteten Maßnahme** plus, falls gesetzt, die **Annahme Strommix**. Nichts wird geschätzt oder von einer KI berechnet.
2. Eine Maßnahme ändert Datenströme: z. B. „Gas Härteofen −60 %“ oder „Netzstrom +3,4 GWh“. Jede Änderung wird mit dem Faktor des Ist-Jahres bewertet: Änderung × Faktor = Änderung CO2e. Dieselben Zeilen bekommen Preise aus dem Ist-Jahr (Energie, Netzentgelt, Brennstoff, Einspeisung).
3. Der Zielpfad ist eine gerade Linie vom Basisjahr 2023 zum Zielwert 2030. Gemessen wird Scope 1+2 standortbasiert (Entscheidung 2026-12-10), Scope 3 getrennt.
4. Zu jeder Zahl gibt es einen Rechenweg für den Info-Button: `explainScenarioYear`, `explainTargetPoint`, `explainMeasure`, Text mit `renderScenarioExplanation` (Deutsch/Englisch).
5. Ein Durchlauf dauert rund 3 ms. Regler und Schalter im Präsentationsmodus können also live rechnen.

```
node db/tools/scenario.mjs data/demo/musterwerk-metall.sqlite [--scenario 2] [--measures 6,7,8] [--co2-price 100] [--grid-2030 0.25]
```

## Maßnahmen-Format (einheitlich, in `measure.activity_change_json`)

```json
{ "implemented": false,
  "effects": [
    { "streamCode": "gas_furnace", "change": { "kind": "relative", "pct": -60 }, "sourceCode": "hardening_furnace" },
    { "streamCode": "el_grid_import", "change": { "kind": "absolute", "quantity": 3400000, "unitCode": "kWh" },
      "sourceCode": "hardening_furnace", "noteKey": "measure_note.furnace_electric" } ] }
```

| Art | Bedeutung |
| --- | --- |
| `relative` | Prozent der Menge des Ist-Jahres (bei Unterzählern deren Anteil) |
| `absolute` | feste Menge pro Jahr, Einheit wird umgerechnet |
| `supplier_share` | Anteil eines Lieferanten erhöhen (z. B. CO2-armer Stahl 60 %); die Menge wandert von den übrigen Lieferanten, bewertet mit deren Faktoren |

| `market_factor` | marktbasierter Stromfaktor mit und ohne Maßnahme (Ökostrom-Vertrag) |

`opex_delta_eur_per_year` heißt jetzt: laufende Kosten **ohne** Energie und CO2-Preis (z. B. Wartung, Mehrpreis Ökostrom). Energie- und CO2-Kosten folgen aus den Effekten.

**Umgesetzte Maßnahmen** (`implemented: true`) stecken schon in den Ist-Zahlen. Ihre Effekte beschreiben, was sie verändert haben. Eingeschaltet (Standard) ändert sich nichts; ausgeschaltet nimmt der Rechner ihre Wirkung ab 2027 wieder heraus („Was wäre ohne?“, Entscheidung 2026-12-10). Der Maßnahmen-Rechner zeigt auch für sie Einsparung, Amortisation und Vermeidungskosten.

## Maßnahmen-Rechner

| Wert | Rechnung |
| --- | --- |
| CO2e pro Jahr | Summe der Änderungszeilen je Scope (Strommix-Annahme des ersten Wirkungsjahres eingerechnet) |
| Kostenänderung pro Jahr | Energie + CO2-Preis (BEHG bzw. ETS 2 auf Verbrennungs-CO2e) + laufende Kosten |
| Amortisation | Investition / jährliche Einsparung (zusätzlich mit internem CO2-Preis) |
| CO2-Vermeidungskosten | (Investition / Nutzungsdauer + Kostenänderung pro Jahr) / Einsparung in t |
| Förderrelevante Einsparung | BAFA-Faktoren (EEW), nur hier, nie in der Bilanz. Strom gespart × 0,435, zusätzlicher Strom × 0,107, Brennstoffe auf Heizwert umgerechnet |

Heizwerte für die BAFA-Umrechnung: EBeV 2030, Anlage 2, Teil 4 (Erdgas Hi/Hs 0,903; Diesel 0,845 t/1000 l × 42,8 GJ/t; Benzin 0,755 t/1000 l × 43,5 GJ/t; Flüssiggas 46,0 GJ/t).

## Annahmen und Vereinfachungen

- Alles außer den Maßnahmen bleibt auf dem Stand 2026: Produktion, Preise, Faktoren.
- Strommix: Standard konstant (Faktor 2026, 0,372 kg CO2e/kWh). Optional sinkt der standortbasierte Faktor linear bis 2030 auf einen gesetzten Wert. Das ist als Annahme gekennzeichnet; eine freie amtliche Prognose gibt es nicht.
- Marktbasiert: Änderungen beim Netzstrom mit dem Durchschnittsfaktor 2026 (Annahme: Herkunftsnachweise wachsen mit).
- CO2-Preis: 2027 letzter BEHG-Preis (60 €/t, Korridor 55–65 €/t), ab 2028 ETS-2-Annahme aus der Preistabelle; der Regler ersetzt den Preis ab 2027.
- Leistungspreis (Spitzenlast) wird nicht fortgeschrieben (Hinweis `capacity_price_not_projected`).
- Maßnahmen wirken ab ihrem Startjahr mit vollem Jahreseffekt.

## Demo-Szenarien

| Nr. | Szenario | Maßnahmen |
| --- | --- | --- |
| 1 | Umgesetzte Maßnahmen | 1–5 |
| 2 | Plan 2030 | 1–10 |
| 3 | Plan 2030 plus Zusatzmaßnahmen | 1–13: zusätzlich Effizienzpaket Antriebe (−700 MWh), Rekuperatorbrenner Härteofen (−1,2 GWh Gas), Solarpark 5 MWp mit Direktleitung und 5-MWh-Speicher |

Entscheidung 2026-12-10: Die Demo zeigt die Lücke von Plan 2030 ehrlich, der Moderator schließt sie live mit den Zusatzmaßnahmen.

## Demo-Ergebnis (Strommix konstant)

| | Basis 2023 | Ziel 2030 | Szenario 2030 | Ergebnis |
| --- | --- | --- | --- | --- |
| Scope 1+2 (standortbasiert) | 5.627 t | 3.264 t (−42 %) | 5.099 t (−9 %) | verfehlt, Lücke 1.836 t |
| Scope 3 | 41.195 t | 30.896 t (−25 %) | 26.853 t (−35 %) | erreicht |
| Scope 1+2 mit Szenario 3 | 5.627 t | 3.264 t | 3.224 t (−43 %) | knapp erreicht |

Hauptgrund für die Lücke: Der Hybrid-Härteofen ersetzt Gas (0,18 kg/kWh) durch Netzstrom (0,37 kg/kWh) und erhöht Scope 1+2 mit heutigem Strommix um rund 220 t pro Jahr. Sinkt der Netzstrom-Faktor bis 2030 auf 0,20 kg/kWh, ist das Ziel knapp erreicht (−44 %); bei 0,25 kg/kWh bleibt es bei −34 %.
