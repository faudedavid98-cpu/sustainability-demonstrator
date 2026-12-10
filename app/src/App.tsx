import { useCallback, useReducer, useState, type CSSProperties } from 'react';
import { kioskConfig, type PresentationMode } from './config';
import { FpsMeter } from './kiosk/FpsMeter';
import { useCornerTaps } from './kiosk/useCornerTaps';
import { useIdleTimer } from './kiosk/useIdleTimer';
import { useKioskGuards } from './kiosk/useKioskGuards';
import { useLanguage } from './i18n/LanguageContext';
import { DEFAULT_LANGUAGE, LANGUAGES } from './i18n/translate';
import { initialNavState, navReducer } from './navigation/navStack';
import { PlaceholderScene } from './scene/PlaceholderScene';
import { Breadcrumb } from './ui/Breadcrumb';
import { PlaceholderView } from './ui/PlaceholderView';
import brandLogo from './assets/ubineum-logo.svg';

export function App() {
  useKioskGuards();
  const { language, setLanguage, t } = useLanguage();

  const [nav, dispatch] = useReducer(navReducer, initialNavState);
  const [mode, setMode] = useState<PresentationMode>('visitor');
  const [showFps, setShowFps] = useState(import.meta.env.DEV);

  const goHome = useCallback(() => dispatch({ type: 'home' }), []);
  useIdleTimer(kioskConfig.idleTimeoutSeconds * 1000, () => {
    goHome();
    setMode('visitor');
    setLanguage(DEFAULT_LANGUAGE);
  });

  const toggleFps = useCallback(() => setShowFps((v) => !v), []);
  const onCornerTap = useCornerTaps(kioskConfig.fpsToggleTaps, kioskConfig.fpsToggleWindowMs, toggleFps);

  const depth = nav.stack.length;

  return (
    <div
      className="kiosk"
      data-mode={mode}
      style={{ '--transition-ms': `${kioskConfig.transitionMs}ms` } as CSSProperties}
    >
      <PlaceholderScene />

      <header className="topbar">
        <div className="brand-logo">
          <img src={brandLogo} alt="ubineum" draggable={false} />
        </div>
        <button type="button" className="btn btn-home" onClick={goHome} disabled={depth === 0}>
          {t('nav.start')}
        </button>
        <Breadcrumb stack={nav.stack} onJump={(d) => dispatch({ type: 'jump', depth: d })} />
        <div className="switch" role="group" aria-label={t('language.label')}>
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={language === lang ? 'btn active' : 'btn'}
              onClick={() => setLanguage(lang)}
              lang={lang}
            >
              {lang.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="switch" role="group" aria-label={t('mode.label')}>
          <button
            type="button"
            className={mode === 'visitor' ? 'btn active' : 'btn'}
            onClick={() => setMode('visitor')}
          >
            {t('mode.visitor')}
          </button>
          <button
            type="button"
            className={mode === 'presenter' ? 'btn active' : 'btn'}
            onClick={() => setMode('presenter')}
          >
            {t('mode.presenter')}
          </button>
        </div>
      </header>

      <main className="content">
        <div key={depth} className={`view view-${nav.direction}`}>
          <PlaceholderView stack={nav.stack} onOpen={(level) => dispatch({ type: 'push', level })} />
        </div>
      </main>

      {depth > 0 && (
        <button type="button" className="btn btn-back" onClick={() => dispatch({ type: 'back' })}>
          {t('nav.back')}
        </button>
      )}

      {/* Hidden service corner: tap 5× quickly to toggle the FPS meter. */}
      <div className="service-corner" onPointerDown={onCornerTap} aria-hidden />
      {showFps && <FpsMeter />}
    </div>
  );
}
