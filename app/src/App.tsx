import { useCallback, useReducer, useState, type CSSProperties } from 'react';
import { kioskConfig, type PresentationMode } from './config';
import { FpsMeter } from './kiosk/FpsMeter';
import { useCornerTaps } from './kiosk/useCornerTaps';
import { useIdleTimer } from './kiosk/useIdleTimer';
import { useKioskGuards } from './kiosk/useKioskGuards';
import { initialNavState, navReducer } from './navigation/navStack';
import { PlaceholderScene } from './scene/PlaceholderScene';
import { Breadcrumb } from './ui/Breadcrumb';
import { PlaceholderView } from './ui/PlaceholderView';

export function App() {
  useKioskGuards();

  const [nav, dispatch] = useReducer(navReducer, initialNavState);
  const [mode, setMode] = useState<PresentationMode>('visitor');
  const [showFps, setShowFps] = useState(import.meta.env.DEV);

  const goHome = useCallback(() => dispatch({ type: 'home' }), []);
  useIdleTimer(kioskConfig.idleTimeoutSeconds * 1000, () => {
    goHome();
    setMode('visitor');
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
        <button type="button" className="btn btn-home" onClick={goHome} disabled={depth === 0}>
          Start
        </button>
        <Breadcrumb stack={nav.stack} onJump={(d) => dispatch({ type: 'jump', depth: d })} />
        <div className="mode-switch" role="group" aria-label="Modus">
          <button
            type="button"
            className={mode === 'visitor' ? 'btn active' : 'btn'}
            onClick={() => setMode('visitor')}
          >
            Besucher
          </button>
          <button
            type="button"
            className={mode === 'presenter' ? 'btn active' : 'btn'}
            onClick={() => setMode('presenter')}
          >
            Präsentation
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
          Zurück
        </button>
      )}

      {/* Hidden service corner: tap 5× quickly to toggle the FPS meter. */}
      <div className="service-corner" onPointerDown={onCornerTap} aria-hidden />
      {showFps && <FpsMeter />}
    </div>
  );
}
