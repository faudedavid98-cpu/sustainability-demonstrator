import { explainMeasure } from '@sustainability/core';
import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { DrillNode, YearModel } from '../model/drill';
import { formatNumberPlain, formatSignedValueText } from '../model/format';
import { InfoButton } from './InfoButton';
import { useView } from './ViewContext';

/** Source codes of a node and everything below it. */
function sourceCodesBelow(model: YearModel, node: DrillNode): Set<string> {
  const codes = new Set<string>();
  const walk = (n: DrillNode) => {
    if (n.sourceCode) codes.add(n.sourceCode);
    for (const id of n.childIds) walk(model.nodes.get(id)!);
  };
  walk(node);
  return codes;
}

/** Short hint for measures whose number needs context: raises emissions, or counts only market-based. */
export function measureHint(
  m: { co2eKg: { scope1: number; scope2Location: number; scope2Market: number; scope3: number } },
  method: 'location' | 'market',
): 'measure.increase' | 'measure.marketOnly' | null {
  const c = m.co2eKg;
  const co2 = c.scope1 + (method === 'market' ? c.scope2Market : c.scope2Location) + c.scope3;
  if (co2 > 0.5) return 'measure.increase';
  if (method === 'location' && Math.abs(co2) < 0.5 && Math.abs(c.scope2Market) >= 0.5) return 'measure.marketOnly';
  return null;
}

/** Measures that belong to the sources of this node (from the measure calculator, AP18). */
export function MeasureCards({ model, node }: { model: YearModel; node: DrillNode }) {
  const { t, language } = useLanguage();
  const { data, label } = useData();
  const { scenario, mode, method, openScenarios } = useView();
  if (node.kind === 'total' || node.kind === 'scope') return null;
  const codes = sourceCodesBelow(model, node);
  const measures = scenario.measures.filter((m) => {
    const code = data.scenario.measureSources[String(m.measureId)];
    return code !== null && code !== undefined && codes.has(code);
  });
  if (measures.length === 0) return null;

  return (
    <section className="drill-section">
      <h3 className="eyebrow">{t('panel.measures')}</h3>
      {measures.map((m) => {
        const co2 = m.co2eKg.scope1 + (method === 'market' ? m.co2eKg.scope2Market : m.co2eKg.scope2Location) + m.co2eKg.scope3;
        const hint = measureHint(m, method);
        return (
          <div key={m.measureId} className={`measure-card ${m.implemented ? 'is-done' : ''}`}>
            <div className="measure-text">
              <span className="eyebrow">
                {m.implemented ? t('measure.implemented', { year: m.startYear }) : t('measure.planned', { year: m.startYear })}
              </span>
              <strong>{label(m.nameKey)}</strong>
              {hint && <span className={`measure-hint ${hint === 'measure.increase' ? 'is-increase' : ''}`}>{t(hint)}</span>}
              <span className="muted with-info">
                <span className={co2 > 0.5 ? 'is-increase' : undefined}>{t('measure.saving', { value: formatSignedValueText(co2, 'co2e', language) })}</span> ·{' '}
                {m.paybackYears !== null
                  ? t('measure.payback', { years: formatNumberPlain(m.paybackYears, language, 1) })
                  : t('measure.noPayback')}
                <InfoButton target={{ kind: 'scenario', explanation: explainMeasure(scenario, m.measureId, method), title: label(m.nameKey) }} />
              </span>
            </div>
            {mode === 'presenter' && (
              <button type="button" className="btn btn-small" onClick={() => openScenarios(m.measureId)}>
                {t('measure.open')} ›
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
