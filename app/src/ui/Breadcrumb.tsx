import { useLanguage } from '../i18n/LanguageContext';
import type { NavLevel } from '../navigation/navStack';

interface Props {
  stack: NavLevel[];
  onJump: (depth: number) => void;
}

export function Breadcrumb({ stack, onJump }: Props) {
  const { t } = useLanguage();
  return (
    <nav className="breadcrumb" aria-label={t('nav.path')}>
      <button type="button" className="crumb" onClick={() => onJump(0)} disabled={stack.length === 0}>
        {t('nav.overview')}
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
            {t(level.labelKey, level.labelParams)}
          </button>
        </span>
      ))}
    </nav>
  );
}
