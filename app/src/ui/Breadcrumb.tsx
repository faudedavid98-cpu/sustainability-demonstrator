import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { NavLevel } from '../navigation/navStack';

interface Props {
  stack: NavLevel[];
  onJump: (depth: number) => void;
}

export function Breadcrumb({ stack, onJump }: Props) {
  const { t } = useLanguage();
  const { label } = useData();
  return (
    <nav className="breadcrumb" aria-label={t('nav.path')}>
      <button type="button" className="crumb" onClick={() => onJump(0)} disabled={stack.length === 0}>
        {t('nav.overview')}
      </button>
      {stack.map((level, index) => (
        <span key={`${level.id}-${index}`} className="crumb-wrap">
          <span className="crumb-sep" aria-hidden>
            ›
          </span>
          <button
            type="button"
            className="crumb"
            onClick={() => onJump(index + 1)}
            disabled={index === stack.length - 1}
          >
            {label(level.labelKey)}
          </button>
        </span>
      ))}
    </nav>
  );
}
