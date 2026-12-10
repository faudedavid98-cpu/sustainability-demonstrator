import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { formatPercent, formatValueText } from '../model/format';
import { nodeValue } from '../model/drill';
import { InfoButton } from './InfoButton';
import { Value } from './Value';
import { useView } from './ViewContext';

/** Overview: total and the three scopes, each with info button and tap to drill down. */
export function KpiBar() {
  const { t, language } = useLanguage();
  const { data, model: getModel } = useData();
  const { model, unit, year, method, openNode } = useView();
  const root = model.root;
  const firstYear = data.years[0]!;
  const first = year !== firstYear ? getModel(firstYear, method)?.root : null;
  const change = first && nodeValue(first, unit) !== 0 ? nodeValue(root, unit) / nodeValue(first, unit) - 1 : null;
  const scopes = root.childIds.map((id) => model.nodes.get(id)!);
  const total = nodeValue(root, unit);

  return (
    <section className="kpi-bar" aria-label={t('kpi.total', { year })}>
      <div className="kpi kpi-total">
        <div className="kpi-head">
          <span className="eyebrow">{unit === 'co2e' ? t('kpi.total', { year }) : t('kpi.realCosts', { year })}</span>
          <InfoButton target={{ kind: 'node', nodeId: root.id, unit }} />
        </div>
        <Value value={total} unit={unit} className="kpi-hero" />
        <div className="kpi-sub">
          {change !== null && (
            <span className={change <= 0 ? 'trend down' : 'trend up'}>
              {change <= 0 ? '▼' : '▲'} {formatPercent(Math.abs(change), language)} {t('kpi.since', { year: firstYear })}
            </span>
          )}
          {unit === 'eur' && (
            <span className="shadow-hint">
              + {formatValueText(root.shadowEur, 'eur', language)} {t('kpi.shadow')}
              <InfoButton target={{ kind: 'shadow', nodeId: root.id }} />
            </span>
          )}
        </div>
      </div>
      {scopes.map((s) => {
        const v = nodeValue(s, unit);
        const share = total !== 0 ? v / total : 0;
        return (
          <div key={s.id} className="kpi kpi-scope" data-scope={s.scope}>
            <button type="button" className="kpi-open" onClick={() => openNode(s.id)}>
              <span className="eyebrow">
                <span className="scope-dot" aria-hidden /> {t(`kpi.scope${s.scope}` as 'kpi.scope1')}
              </span>
              <Value value={v} unit={unit} className="kpi-value" />
              <span className="kpi-bar-track">
                <span className="kpi-bar-fill" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
              </span>
              {unit === 'eur' && (
                <span className="shadow-hint">
                  + {formatValueText(s.shadowEur, 'eur', language)} {t('kpi.shadow')}
                </span>
              )}
            </button>
            <InfoButton target={{ kind: 'node', nodeId: s.id, unit }} className="kpi-info" />
          </div>
        );
      })}
    </section>
  );
}
