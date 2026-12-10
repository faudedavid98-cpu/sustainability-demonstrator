import { explainMeasure } from '@sustainability/core';
import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { DrillNode, YearModel } from '../model/drill';
import { formatNumberPlain, formatValueText } from '../model/format';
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
        return (
          <div key={m.measureId} className={`measure-card ${m.implemented ? 'is-done' : ''}`}>
            <div className="measure-text">
              <span className="eyebrow">
                {m.implemented ? t('measure.implemented', { year: m.startYear }) : t('measure.planned', { year: m.startYear })}
              </span>
              <strong>{label(m.nameKey)}</strong>
              <span className="muted with-info">
                {t('measure.saving', { value: formatValueText(co2, 'co2e', language) })} ·{' '}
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
