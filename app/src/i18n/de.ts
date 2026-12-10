/** German texts. The source of truth for all keys; en.ts must match. */
export const de = {
  'nav.start': 'Start',
  'nav.back': 'Zurück',
  'nav.overview': 'Übersicht',
  'nav.path': 'Pfad',
  'mode.label': 'Modus',
  'mode.visitor': 'Besucher',
  'mode.presenter': 'Präsentation',
  'language.label': 'Sprache',
  'placeholder.hint': 'Platzhalter. Inhalte folgen in AP9.',
  'placeholder.area': 'Bereich {n}',
  'placeholder.leaf': 'Unterste Ebene. Hier steht später die Herleitung: Rohwert, Faktor, Quelle, Datenpunkt.',
  'fps.min': 'min',
  'fps.worst': 'max. Frame',
  'fps.slow': 'langsam',
} as const;

export type TextKey = keyof typeof de;
export type Dictionary = Record<TextKey, string>;
