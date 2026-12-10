# Hinweise für Claude

Touch-Kiosk-Demonstrator für CO2e (Scope 1/2/3) und Kosten, später ESRS-erweiterbar. Überblick in [README.md](README.md).

## Vor jeder Arbeit lesen

- [docs/arbeitsregeln.md](docs/arbeitsregeln.md): Branches, PRs, Freigaben, Sprache
- [docs/entscheidungen.md](docs/entscheidungen.md): getroffene Entscheidungen und offene Punkte
- [docs/arbeitspakete.md](docs/arbeitspakete.md): Arbeitspakete, Abhängigkeiten, Status
- Ausführliches Konzept: Claude Doc, verlinkt in [docs/konzept.md](docs/konzept.md)

## Regeln

- Auf Deutsch antworten und dokumentieren, einfach erklären. Code und Bezeichner auf Englisch.
- Anforderungen hinterfragen, Lücken und Falschannahmen benennen, Entscheidungsinfos neutral darstellen.
- Vor Repo-Anlage, Code-Änderung, Push, Merge oder PR erst fragen, als klickbare Auswahl.
- Nie direkt auf `main` arbeiten. Je Arbeitspaket ein Branch und ein PR.
- Neue Entscheidungen in `docs/entscheidungen.md` eintragen, AP-Status in `docs/arbeitspakete.md` pflegen.
- Die KI rechnet nie selbst Emissionen; Berechnungen laufen deterministisch im Rechenkern.
