import type { NavLevel } from '../navigation/navStack';

interface Props {
  stack: NavLevel[];
  onOpen: (level: NavLevel) => void;
}

const MAX_DEPTH = 4;

/**
 * Neutral placeholder content to exercise the drilldown mechanics.
 * Real views (scopes, sites, sources, derivation) come in AP9.
 */
export function PlaceholderView({ stack, onOpen }: Props) {
  const depth = stack.length;
  const parent = stack[depth - 1];
  const prefix = parent ? `${parent.id}-` : '';

  if (depth >= MAX_DEPTH) {
    return (
      <section className="panel">
        <h2>{parent?.label}</h2>
        <p>Unterste Ebene. Hier steht später die Herleitung: Rohwert, Faktor, Quelle, Datenpunkt.</p>
      </section>
    );
  }

  const tiles = [1, 2, 3].map((n) => ({
    id: `${prefix}${n}`,
    label: depth === 0 ? `Bereich ${n}` : `${parent?.label ?? ''}.${n}`,
  }));

  return (
    <section className="panel">
      <h2>{depth === 0 ? 'Übersicht' : parent?.label}</h2>
      <p className="hint">Platzhalter. Inhalte folgen in AP9.</p>
      <div className="tiles">
        {tiles.map((tile) => (
          <button key={tile.id} type="button" className="tile" onClick={() => onOpen(tile)}>
            {tile.label}
          </button>
        ))}
      </div>
    </section>
  );
}
