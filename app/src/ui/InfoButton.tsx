import { useLanguage } from '../i18n/LanguageContext';
import { useInfo, type InfoTarget } from './InfoContext';

/** Small, plain "i" next to every sum; opens the calculation (Davids Anforderung). */
export function InfoButton({ target, className }: { target: InfoTarget; className?: string }) {
  const { t } = useLanguage();
  const { open } = useInfo();
  return (
    <button
      type="button"
      className={`info-btn ${className ?? ''}`}
      aria-label={t('info.open')}
      onClick={(e) => {
        e.stopPropagation();
        open(target);
      }}
    >
      i
    </button>
  );
}
