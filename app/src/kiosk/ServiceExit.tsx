import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { exitKiosk, inKioskApp } from './native';

const CONFIRM_MS = 5_000;

/**
 * Maintenance exit for staff, shown together with the FPS meter (service corner, 5 taps).
 * Two steps: the first tap arms the button for a few seconds, the second ends the app.
 */
export function ServiceExit() {
  const { t } = useLanguage();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);

  if (!inKioskApp) return null;
  return (
    <button
      type="button"
      className={armed ? 'btn btn-small service-exit armed' : 'btn btn-small service-exit'}
      onClick={() => (armed ? exitKiosk() : setArmed(true))}
    >
      {armed ? t('service.exitConfirm') : t('service.exit')}
    </button>
  );
}
