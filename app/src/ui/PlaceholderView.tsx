import { useLanguage } from '../i18n/LanguageContext';
import type { NavLevel } from '../navigation/navStack';

interface Props {
  stack: NavLevel[];
  onOpen: (level: NavLevel) => void;
}

const MAX_DEPTH = 4;

/**
 * Neutral placeholder content to exercise the drilldown mechanics.
 * Real views (scopes, sites, sources, derivation) come in AP9.
 * Placeholder ids are paths like "2.3.1" and double as the label number.
 */
export function PlaceholderView({ stack, onOpen }: Props) {
  const { t } = useLanguage();
  const depth = stack.length;
  const parent = stack[depth - 1];
  const title = parent ? t(parent.labelKey, parent.labelParams) : t('nav.overview');

  if (depth >= MAX_DEPTH) {
    return (
      <section className="panel">
        <h2>{title}</h2>
        <p>{t('placeholder.leaf')}</p>
      </section>
    );
  }

  const tiles: NavLevel[] = [1, 2, 3].map((n) => {
    const id = parent ? `${parent.id}.${n}` : String(n);
    return { id, labelKey: 'placeholder.area', labelParams: { n: id } };
  });

  return (
    <section className="panel">
      <h2>{title}</h2>
      <p className="hint">{t('placeholder.hint')}</p>
      <div className="tiles">
        {tiles.map((tile) => (
          <button key={tile.id} type="button" className="tile" onClick={() => onOpen(tile)}>
            {t(tile.labelKey, tile.labelParams)}
          </button>
        ))}
      </div>
    </section>
  );
}
