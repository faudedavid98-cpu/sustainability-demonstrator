import { explainMeasure, explainScenarioYear, explainTargetPoint, type TargetResult } from '@sustainability/core';
import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { formatNumberPlain, formatSignedPercent, formatSignedValueText, formatValueText } from '../model/format';
import { measureHint } from '../ui/MeasureCards';
import { InfoButton } from '../ui/InfoButton';
import { Value } from '../ui/Value';
import { useView } from '../ui/ViewContext';
import { defaultScenarioState } from './scenarioRun';

/**
 * Scenario screen (presenter mode): target path to 2030, measures on/off,
 * CO2 price and grid mix sliders. Every change recalculates the core live.
 */
export function ScenarioView({ highlightMeasureId }: { highlightMeasureId: number | null }) {
  const { t, language } = useLanguage();
  const { data, label } = useData();
  const { scenario, scenarioState, setScenarioState, method } = useView();
  const endYear = scenario.endYear;
  const end = scenario.years.find((y) => y.year === endYear);
  const endCosts = end?.costs;
  const refGrid = scenario.referenceGridKgPerKwh ?? 0.372;

  const toggle = (id: number) => {
    const on = scenarioState.enabledMeasureIds.includes(id);
    const enabled = on ? scenarioState.enabledMeasureIds.filter((x) => x !== id) : [...scenarioState.enabledMeasureIds, id].sort((a, b) => a - b);
    setScenarioState({ ...scenarioState, scenarioId: null, enabledMeasureIds: enabled });
  };

  return (
    <section className="scenario-view">
      <div className="scenario-main">
        <h2 className="drill-title">{t('scenario.title', { year: endYear })}</h2>
        {scenario.targets.map((tg) => (
          <TargetBlock key={tg.targetId} target={tg} />
        ))}
        {endCosts && (
          <div className="scenario-costs">
            <span className="eyebrow">{t('scenario.costs', { year: endYear })}</span>
            <span className="with-info">
              <Value value={endCosts.energyEur + endCosts.carbonEur + endCosts.opexEur} unit="eur" className="kpi-value" />
              <InfoButton target={{ kind: 'scenarioCosts', year: endYear }} />
            </span>
            <span className="muted">
              + {formatValueText(endCosts.shadowEur, 'eur', language)} {t('kpi.shadow')}
            </span>
          </div>
        )}
      </div>

      <div className="scenario-side">
        <div className="control">
          <span className="eyebrow">{t('scenario.choose')}</span>
          <div className="chips">
            {data.scenario.scenarios.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`btn ${scenarioState.scenarioId === s.id ? 'active' : ''}`}
                onClick={() => setScenarioState({ ...scenarioState, scenarioId: s.id, enabledMeasureIds: s.measureIds })}
              >
                {label(s.nameKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="control">
          <span className="eyebrow">
            {t('scenario.carbonPrice')}:{' '}
            <strong>
              {scenarioState.carbonPriceEurPerT === null
                ? t('scenario.carbonPriceDefault')
                : t('scenario.carbonPriceValue', { value: formatNumberPlain(scenarioState.carbonPriceEurPerT, language) })}
            </strong>
          </span>
          <input
            type="range"
            min={0}
            max={300}
            step={5}
            value={scenarioState.carbonPriceEurPerT ?? 60}
            onChange={(e) => setScenarioState({ ...scenarioState, carbonPriceEurPerT: Number(e.target.value) })}
          />
        </div>

        <div className="control">
          <span className="eyebrow">
            {t('scenario.grid', { year: endYear })}:{' '}
            <strong>
              {scenarioState.gridLocationKgPerKwhEnd === null
                ? `${t('scenario.gridDefault')} (${formatNumberPlain(refGrid, language, 3)})`
                : t('scenario.gridValue', { value: formatNumberPlain(scenarioState.gridLocationKgPerKwhEnd, language, 3) })}
            </strong>
          </span>
          <input
            type="range"
            min={0.1}
            max={Math.round(refGrid * 100) / 100}
            step={0.01}
            value={scenarioState.gridLocationKgPerKwhEnd ?? refGrid}
            onChange={(e) => {
              const v = Number(e.target.value);
              setScenarioState({ ...scenarioState, gridLocationKgPerKwhEnd: v >= refGrid - 0.005 ? null : v });
            }}
          />
          <span className="muted small">{t('scenario.assumption')}</span>
        </div>

        <div className="control">
          <span className="eyebrow">{t('scenario.measures')}</span>
          <ul className="measure-list">
            {scenario.measures.map((m) => {
              const on = scenarioState.enabledMeasureIds.includes(m.measureId);
              const co2 = m.co2eKg.scope1 + (method === 'market' ? m.co2eKg.scope2Market : m.co2eKg.scope2Location) + m.co2eKg.scope3;
              const hint = measureHint(m, method);
              return (
                <li key={m.measureId} className={`measure-row ${on ? 'is-on' : ''} ${highlightMeasureId === m.measureId ? 'is-highlight' : ''}`}>
                  <button type="button" className="measure-toggle" onClick={() => toggle(m.measureId)} aria-pressed={on}>
                    <span className="toggle" aria-hidden />
                    <span className="measure-name">
                      {label(m.nameKey)}
                      <span className="muted small">
                        {m.implemented ? t('measure.implemented', { year: m.startYear }) : t('measure.planned', { year: m.startYear })}
                      </span>
                      {hint && <span className={`measure-hint small ${hint === 'measure.increase' ? 'is-increase' : ''}`}>{t(hint)}</span>}
                    </span>
                    <span className={`measure-figures ${co2 > 0.5 ? 'is-increase' : ''}`}>
                      {formatSignedValueText(co2, 'co2e', language)}
                      <span className="muted small">
                        {m.paybackYears !== null ? t('measure.payback', { years: formatNumberPlain(m.paybackYears, language, 1) }) : t('measure.noPayback')}
                      </span>
                    </span>
                  </button>
                  <InfoButton target={{ kind: 'scenario', explanation: explainMeasure(scenario, m.measureId, method), title: label(m.nameKey) }} />
                </li>
              );
            })}
          </ul>
        </div>

        <button type="button" className="btn" onClick={() => setScenarioState(defaultScenarioState(data))}>
          {t('scenario.reset')}
        </button>
      </div>
    </section>
  );
}

function TargetBlock({ target }: { target: TargetResult }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { scenario, scenarioState } = useView();
  const value = target.valueAtTargetYearKg ?? 0;
  const reached = target.reached;
  const scopesText = `Scope ${target.scopes.join('+')}`;
  // planned measures that raise this target's scopes (e.g. hybrid furnace with today's grid mix): explain the rise in the curve
  const rises = scenario.measures
    .filter((m) => scenarioState.enabledMeasureIds.includes(m.measureId) && m.startYear > scenario.referenceYear)
    .map((m) => {
      const c = m.co2eKg;
      const v =
        (target.scopes.includes(1) ? c.scope1 : 0) +
        (target.scopes.includes(2) ? (target.scope2Method === 'market' ? c.scope2Market : c.scope2Location) : 0) +
        (target.scopes.includes(3) ? c.scope3 : 0);
      return { m, v };
    })
    .filter((x) => x.v > 0.5);
  return (
    <div className="target-block">
      <div className="target-head">
        <strong>{label(target.nameKey)}</strong>
        <span className={`badge ${reached ? 'ok' : 'miss'}`}>
          {reached ? t('scenario.reached') : t('scenario.missed')}
          {!reached && target.gapKg !== null && ` · ${t('scenario.gap', { value: formatValueText(target.gapKg, 'co2e', language) })}`}
        </span>
      </div>
      <div className="target-kpis">
        <div>
          <span className="eyebrow">
            {t('scenario.projected')} {target.targetYear}
          </span>
          <span className="with-info">
            <Value value={value} unit="co2e" className="kpi-value" />
            <InfoButton
              target={{
                kind: 'scenario',
                explanation: explainScenarioYear(scenario, target.targetYear, target.scopes, target.scope2Method),
                title: `${label(target.nameKey)} · ${target.targetYear}`,
                note: target.scopes.length < 3 ? t('scenario.scopeNote', { scopes: scopesText }) : undefined,
              }}
            />
          </span>
          {target.reductionAchievedPct !== null && (
            <span className="muted">
              {formatSignedPercent(-target.reductionAchievedPct / 100, language)} {t('kpi.since', { year: target.baseYear })}
            </span>
          )}
        </div>
        <div>
          <span className="eyebrow">
            {t('scenario.target')} {target.targetYear}
          </span>
          <span className="with-info">
            <Value value={target.targetKg} unit="co2e" className="kpi-value" />
            <InfoButton target={{ kind: 'scenario', explanation: explainTargetPoint(scenario, target.targetId, target.targetYear) }} />
          </span>
          <span className="muted">
            {formatSignedPercent(-target.reductionPct / 100, language)} {t('kpi.since', { year: target.baseYear })}
          </span>
        </div>
      </div>
      <div className="chart-legend-row">
        <span className="legend-item legend-actual">{t('scenario.actual')}</span>
        <span className="legend-item legend-projected">{t('scenario.projected')}</span>
        <span className="legend-item legend-target">{t('scenario.target')}</span>
      </div>
      <TargetChart target={target} />
      {rises.map(({ m, v }) => (
        <p key={m.measureId} className="target-note">
          {t('scenario.riseNote', { year: m.startYear, name: label(m.nameKey), scopes: scopesText, value: formatValueText(v, 'co2e', language) })}
        </p>
      ))}
    </div>
  );
}

/** Target path (straight line), actual years and projected years. */
function TargetChart({ target }: { target: TargetResult }) {
  const { t, language } = useLanguage();
  const W = 1000;
  const H = 260;
  const pad = { l: 40, r: 40, t: 40, b: 40 };
  const pts = target.path;
  const max = Math.max(...pts.map((p) => Math.max(p.targetKg, p.valueKg ?? 0))) * 1.1 || 1;
  const x = (year: number) => pad.l + ((year - pts[0]!.year) / Math.max(1, pts[pts.length - 1]!.year - pts[0]!.year)) * (W - pad.l - pad.r);
  const y = (kg: number) => pad.t + (1 - kg / max) * (H - pad.t - pad.b);
  const path = (list: { year: number; v: number }[]) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p.year).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const targetLine = path(pts.map((p) => ({ year: p.year, v: p.targetKg })));
  const actual = pts.filter((p) => p.kind === 'actual' && p.valueKg !== null).map((p) => ({ year: p.year, v: p.valueKg! }));
  const lastActual = actual[actual.length - 1];
  const projected = [...(lastActual ? [lastActual] : []), ...pts.filter((p) => p.kind === 'projected' && p.valueKg !== null).map((p) => ({ year: p.year, v: p.valueKg! }))];
  const last = projected[projected.length - 1];
  return (
    <svg className="target-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('scenario.target')}>
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="axis" />
      <path d={targetLine} className="line-target" />
      <path d={path(actual)} className="line-actual" />
      <path d={path(projected)} className="line-projected" />
      {actual.map((p) => (
        <circle key={p.year} cx={x(p.year)} cy={y(p.v)} r={7} className="dot-actual" />
      ))}
      {last && (
        <>
          <circle cx={x(last.year)} cy={y(last.v)} r={9} className="dot-projected" />
          <text x={x(last.year) - 14} y={y(last.v) - 16} textAnchor="end" className="chart-label">
            {formatValueText(last.v, 'co2e', language)}
          </text>
        </>
      )}
      {pts.map((p) => (
        <text key={p.year} x={x(p.year)} y={H - 10} textAnchor="middle" className="chart-year">
          {p.year}
        </text>
      ))}
    </svg>
  );
}
