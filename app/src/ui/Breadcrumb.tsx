import type { NavLevel } from '../navigation/navStack';

interface Props {
  stack: NavLevel[];
  onJump: (depth: number) => void;
}

export function Breadcrumb({ stack, onJump }: Props) {
  return (
    <nav className="breadcrumb" aria-label="Pfad">
      <button type="button" className="crumb" onClick={() => onJump(0)} disabled={stack.length === 0}>
        Übersicht
      </button>
      {stack.map((level, index) => (
        <span key={level.id} className="crumb-wrap">
          <span className="crumb-sep" aria-hidden>
            ›
          </span>
          <button
            type="button"
            className="crumb"
            onClick={() => onJump(index + 1)}
            disabled={index === stack.length - 1}
          >
            {level.label}
          </button>
        </span>
      ))}
    </nav>
  );
}
