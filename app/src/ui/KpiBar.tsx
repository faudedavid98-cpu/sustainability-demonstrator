import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import { formatPercent, formatValueText } from '../model/format';
import { hasRealCost, nodeValue } from '../model/drill';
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
  // sources without a free factor are not in the sum: say so on the total (AP4 gap, O-10)
  const missing = new Set((root.emission?.notes ?? []).filter((n) => n.code === 'factor_missing').map((n) => JSON.stringify(n.params))).size;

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
        {unit === 'co2e' && missing > 0 && (
          <div className="kpi-missing">
            {missing === 1 ? t('kpi.missing1') : t('kpi.missing', { n: missing })}
            <InfoButton target={{ kind: 'node', nodeId: root.id, unit }} />
          </div>
        )}
      </div>
      {scopes.map((s) => {
        const v = nodeValue(s, unit);
        const share = total !== 0 ? v / total : 0;
        const noCost = unit === 'eur' && !hasRealCost(s);
        return (
          <div key={s.id} className="kpi kpi-scope" data-scope={s.scope}>
            <button type="button" className="kpi-open" onClick={() => openNode(s.id)}>
              <span className="eyebrow">
                <span className="scope-dot" aria-hidden /> {t(`kpi.scope${s.scope}` as 'kpi.scope1')}
              </span>
              {noCost ? (
                <span className="value kpi-value value-note">{t(s.costState === 'elsewhere' ? 'cost.elsewhere' : 'cost.none')}</span>
              ) : (
                <Value value={v} unit={unit} className="kpi-value" />
              )}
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
