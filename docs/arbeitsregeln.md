# Arbeitsregeln

So wird in diesem Repository gearbeitet. Die Regeln gelten für Menschen und für Claude gleichermaßen.

## Arbeitspakete, Branches, Pull Requests

- Jedes Arbeitspaket aus [arbeitspakete.md](arbeitspakete.md) bekommt einen eigenen Branch und einen eigenen Pull Request.
- Branch-Namen: `ap<nr>-<kurzname>`, z. B. `ap8-app-grundgeruest`. Branches aus Claude-Sitzungen heißen `claude/…`; der PR-Titel beginnt dann mit der AP-Nummer, z. B. „AP8: App-Grundgerüst“.
- `main` ist immer der freigegebene Stand. Direkt auf `main` wird nicht gearbeitet. Technisch erzwingen lässt sich das im kostenlosen Plan für private Repos nicht (Branch-Schutz braucht GitHub Pro), es gilt als Absprache.
- Ein Pull Request wird erst gemergt, wenn David ihn freigegeben hat.
- Mit jedem Merge wird der Status in [arbeitspakete.md](arbeitspakete.md) aktualisiert.

## Freigaben

Vor diesen Schritten wird immer gefragt: neues Repository anlegen, Code ändern, pushen, Pull Request öffnen, mergen. Fragen und Freigaben laufen als klickbare Auswahl, nicht als Freitext.

## Entscheidungen

Jede Entscheidung, die Technik, Daten oder Umfang prägt, kommt mit Datum, Begründung und Folgen in [entscheidungen.md](entscheidungen.md). Offene Fragen stehen dort ebenfalls, mit dem Arbeitspaket, in dem sie geklärt werden.

## Sprache

- Dokumentation, Commit-Nachrichten und Pull Requests auf Deutsch, in einfachen Worten.
- Code, Bezeichner und Ordnernamen auf Englisch, weil Bibliotheken und Werkzeuge englisch sind.

## Daten und Geheimnisse

- Keine Zugangsdaten, API-Schlüssel oder `.env`-Dateien ins Repository.
- Echte Unternehmensdaten nur nach ausdrücklicher Freigabe und nicht in `data/demo/`.
- Jeder Emissionsfaktor trägt Quelle, Version, Gültigkeitsjahr, Region und Einheit.
