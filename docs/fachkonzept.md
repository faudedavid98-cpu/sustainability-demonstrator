# Fachkonzept (AP1)

Stand: 2026-12-10. Status: alle Punkte von David per Entscheidung festgelegt. Grundlage: [konzept.md](konzept.md), [entscheidungen.md](entscheidungen.md).

## 1. Zweck und Zielgruppe

- Zweck: zeigen, wie CO2e (Scope 1, 2, 3) und Kosten eines Unternehmens nachvollziehbar berechnet, aufgeschlüsselt und gesteuert werden können.
- Zielgruppe: **Mittelstand (entschieden 2026-12-10)**, also Unternehmen mit etwa 100 bis 1.000 Beschäftigten. Hintergrund: Nach Omnibus I sind nur Unternehmen mit mehr als 1.000 Beschäftigten und mehr als 450 Mio. € Umsatz CSRD-pflichtig. Die meisten Besucher sind also nicht selbst berichtspflichtig, bekommen aber Datenanfragen von Kunden, Banken und Versicherern (VSME-Umfang).
- Berichtsstandard: **VSME zuerst, ESRS später (entschieden 2026-12-10)**. Kennzahlen und Herleitungen werden auf die VSME-Angaben bezogen (Basismodul B3: Energie und Treibhausgase, Scope 1 und 2 Pflicht, Scope 3 empfohlen; umfassendes Modul für Ziele und Übergangsplan). ESRS E1 bleibt Ausbau in AP16, das Datenmodell referenziert Datenpunkte deshalb generisch (Standard, Version, Datenpunkt-ID).
- Einsatz: Besuchermodus (Messe, selbsterklärend, 1 bis 3 Minuten Verweildauer) und Präsentationsmodus (Kundentermin, Moderator, volle Tiefe bis zur Herleitung).

## 2. Beispielunternehmen (fiktiv)

Zugeschnitten auf die Zielgruppe Mittelstand, ein Unternehmen ohne Konzernebene:

| Merkmal | Vorschlag |
| --- | --- |
| Name | Musterwerk Metall GmbH (entschieden 2026-12-10) |
| Branche | Metallteile-Zulieferer (Zerspanung, Härterei, Lackierung, Montage), entschieden 2026-12-10 |
| Größe | ca. 400 Beschäftigte, ca. 90 Mio. € Umsatz |
| Standorte | Hauptwerk (Produktion, Verwaltung), Logistiklager |
| Berichtsjahre | 2023 bis 2026, Basisjahr 2023, Zielpfad bis 2030 (entschieden 2026-12-10) |

### Anlagen und Emissionsquellen

Entschieden 2026-12-10: alle 9 Quellen.

| Quelle | Scope | Energieträger | warum im Demo |
| --- | --- | --- | --- |
| Härteofen / Prozesswärme | 1 | Erdgas | größter Scope-1-Block, BEHG-Kosten gut zeigbar |
| Hallenheizung | 1 | Erdgas, später Wärmepumpe | Maßnahme „Umstieg“ als Szenario |
| Notstromaggregat | 1 | Diesel | kleine Quelle, zeigt Vollständigkeit |
| Kältemittel Klimaanlagen | 1 | R410A / R32 (Leckage) | flüchtige Emissionen, oft vergessen |
| Fuhrpark (Pkw, Transporter, Stapler) | 1 | Diesel, Benzin, Gas, Strom | Mischflotte, Umstieg auf E |
| Strombezug Werk | 2 | Netzstrom, Ökostrom-Anteil | standort- vs. marktbasiert |
| PV-Anlage auf dem Dach | – | Eigenerzeugung | senkt Netzbezug, stündliche Daten |
| Ladepark (z. B. 20 Ladepunkte) | 2 | Strom | Brücke zu Phase 3 (OCPP) |
| Druckluft, Lackieranlage, Absaugung | 2 | Strom | Unterzähler, Drilldown auf Anlage |

## 3. Scope-3-Kategorien

Vorschlag für den Demonstrator (übrige Kategorien als „nicht relevant, begründet“ angezeigt). Scope 3 ist bei VSME nur empfohlen; im Demo zeigt es den Mehrwert gegenüber einer reinen Scope-1/2-Bilanz:

| Kat. | Inhalt | Methode im Demo |
| --- | --- | --- |
| 1 | Eingekaufte Waren (Stahl, Aluminium, Lacke, Verpackung) | mengen- und ausgabenbasiert, ein Lieferant spezifisch |
| 3 | Vorkette Brennstoffe und Energie | automatisch aus Scope 1/2 |
| 4 | Transport vorgelagert | tkm-basiert |
| 5 | Abfall | mengenbasiert je Abfallart |
| 6 | Geschäftsreisen | km je Verkehrsmittel |
| 7 | Pendeln der Beschäftigten | Umfrage-Hochrechnung |
| 9 | Transport nachgelagert | tkm-basiert |
| 12 | Entsorgung verkaufter Produkte | mengenbasiert |

Bewusst weggelassen: Kat. 11 (Nutzung verkaufter Produkte) ist für Zulieferer ohne energieverbrauchende Produkte gering; Kat. 2, 8, 10, 13, 14, 15 werden als nicht wesentlich begründet. **Entschieden 2026-12-10:** diese 8 Kategorien.

## 4. Kostenarten

| Kostenart | Inhalt |
| --- | --- |
| Energiekosten | Strom (Arbeit, Leistung, Netzentgelt), Gas, Diesel, Benzin |
| CO2-Kosten | BEHG (55 bis 65 €/t), Ausblick EU-ETS 2 ab 2028 |
| Interner CO2-Schattenpreis | frei einstellbar (z. B. 100 bis 200 €/t) für Szenarien |
| Maßnahmenkosten | Investition, Einsparung pro Jahr, Amortisation, Vermeidungskosten €/t |
| Erlöse / Einsparungen | PV-Eigenverbrauch, Ladestrom-Abrechnung |

Entschieden 2026-12-10: alle oben genannten Kostenarten inklusive Maßnahmen-Rechner. Personal- und Beratungskosten der Berichterstattung werden nicht gezeigt.

## 5. Kennzahlen

Entschieden 2026-12-10: VSME-Pflichtangaben plus Steuerungsgrößen, kein Branchen-Benchmark.

| Kennzahl | Einheit |
| --- | --- |
| CO2e gesamt, je Scope, je Standort, je Quelle | t CO2e |
| Scope 2 standort- und marktbasiert | t CO2e |
| Emissionsintensität je Umsatz | t CO2e / Mio. € (VSME B3) |
| Emissionsintensität je Produktionsmenge | kg CO2e / t Produkt |
| Energieverbrauch gesamt und Anteil erneuerbar | MWh, % (VSME B3) |
| Eigenerzeugung PV, Eigenverbrauchsquote | MWh, % |
| Energie- und CO2-Kosten | €, € je t Produkt |
| Veränderung zum Basisjahr und Zielpfad | %, t CO2e |
| Datenqualität (Anteil gemessen / berechnet / geschätzt) | % |

## 6. Sprachen

Entschieden 2026-12-10: Deutsch und Englisch umschaltbar, alle Texte von Anfang an in Sprachdateien.

## 7. 3D-Inhalte

Szenen: Werk-Übersicht (Halle, Dach mit PV, Ladepark, Lager, Fuhrpark), je Quelle eine hervorhebbare Anlage. Entschieden 2026-12-10: Claude baut über Blender auf Davids Rechner, Basis sind lizenzfreie oder gekaufte Modelle (Lizenz je Modell dokumentieren). Einzelne Hingucker können später von einem Freelancer nachgebessert werden.

## 8. Corporate Design

Entschieden 2026-12-10: Davids eigenes Firmen-CD (Logo, Farben, Schrift). Unterlagen liefert David bis zum Start von AP2. Für Scope-Farben gilt ohnehin: farbenblind-tauglich und konsistent über alle Ansichten.

## 9. Hardware-Empfehlung (Preisrahmen Dezember 2026, netto, ungefähr)

| Variante | Bildschirm | Rechner | Rahmen / Ständer | Summe ca. |
| --- | --- | --- | --- | --- |
| **Einstieg (entschieden 2026-12-10)** | 65 Zoll 4K, PCAP-Touch, 24/7 (z. B. iiyama TE/TF-Serie) | Mini-PC mit Mittelklasse-GPU | mobiler Rollständer | 4.000 bis 6.000 € |
| Messe-Standard | 75 oder 86 Zoll 4K, PCAP, entspiegelt, 24/7 | PC mit RTX-4070-Klasse, Windows 11 IoT | Stele oder Tischgestell, Transportkiste | 8.000 bis 13.000 € |
| Premium | 86 Zoll PCAP als Touchtisch oder Doppel-Display | Workstation-GPU | Messebau-Integration | ab 15.000 € |

Hinweise:
- Günstige 86-Zoll-Schulboards (ab ca. 2.400 €) nutzen meist Infrarot-Touch und Android. Für eine 3D-App mit Windows-PC sind sie nutzbar, aber ungenauer und spiegelnder. Für Messe Empfehlung PCAP mit Anti-Glare.
- Die 3D-Leistung hängt am Rechner, nicht am Bildschirm. 4K mit 60 fps braucht eine dedizierte GPU.
- Mieten (Messe-Ausstatter) ist für seltene Einsätze eine Alternative.
- Entschieden 2026-12-10: Zielklasse Einstieg, ein Gerät für Messe und Kundentermin. Entwickelt wird für 4K, sodass ein späteres 75- oder 86-Zoll-Gerät ohne Softwareänderung läuft. Konkretes Modell wird vor AP11 (Kiosk-Test) ausgewählt.

## 10. Betrieb

Entschieden 2026-12-10: Der Kiosk läuft immer offline. Sobald er im WLAN ist, holt er Updates und neue Faktor-Versionen selbst (signierte Pakete). Keine Fernwartung, keine Live-Daten im Demonstrator 1.0.

## 11. Abgrenzung

Nicht in AP1: Bildschirmabläufe und Design (AP2), Datenbankschema (AP3), konkrete Faktorwerte (AP4), Demo-Datenreihen (AP6).
