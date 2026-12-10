import { useEffect, useState, type CSSProperties } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatNumberPlain, formatPercent, formatValueText } from '../model/format';
import { ATTRACT_STATIONS, ATTRACT_STATION_S, attractIndex } from '../scene/focus';
import type { Statement } from './statements';

/**
 * Idle state (decision AP2): the camera tours the plant (CameraRig) and one
 * key statement per station shows here. Any touch ends the tour; that touch
 * only wakes the kiosk and does not reach the plant below.
 */
export function AttractOverlay({ since, statements, onExit }: { since: number; statements: Statement[]; onExit: () => void }) {
  const { t, language } = useLanguage();
  const [step, setStep] = useState(0);

  useEffect(() => {
    const tick = () => setStep(Math.floor((performance.now() - since) / 1000 / ATTRACT_STATION_S));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [since]);

  const station = ATTRACT_STATIONS[attractIndex(step * ATTRACT_STATION_S)]!;
  const st = statements.find((s) => s.station === station.id);
  const params = st
    ? Object.fromEntries(
        Object.entries(st.params).map(([k, p]) => [
          k,
          p.kind === 'kg'
            ? formatValueText(p.value, 'co2e', language)
            : p.kind === 'share'
              ? formatPercent(p.value, language)
              : p.kind === 'pct'
                ? formatNumberPlain(p.value, language)
                : String(p.value),
        ]),
      )
    : {};

  return (
    <div
      className="attract"
      style={{ '--station-s': `${ATTRACT_STATION_S}s` } as CSSProperties}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onExit();
      }}
    >
      {st && (
        <div key={step} className="attract-statement">
          <p className="attract-main">{t(st.key, params)}</p>
          {st.subKey && <p className="attract-sub">{t(st.subKey, params)}</p>}
        </div>
      )}
      <div className="attract-dots" aria-hidden>
        {ATTRACT_STATIONS.map((s) => (
          <span key={s.id} className={s.id === station.id ? 'is-on' : ''} />
        ))}
      </div>
      <p className="attract-touch">{t('attract.touch')}</p>
    </div>
  );
}
