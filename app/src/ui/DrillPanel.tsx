import type { Explanation } from '@sustainability/core';
import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import {
  directLines,
  hasRealCost,
  dominantScope,
  monthlyCo2e,
  nodeValue,
  scopeOf,
  visibleChildren,
  type DrillNode,
  type ValueUnit,
  type YearModel,
} from '../model/drill';
import { formatNumberPlain, formatPercent, formatQuantity, formatValueText } from '../model/format';

/** Euro text of a node: real value, or why there is none (no cost data / paid in Scope 1 and 2). */
function euroText(node: DrillNode, language: 'de' | 'en', t: ReturnType<typeof useLanguage>['t']): string {
  if (hasRealCost(node)) return formatValueText(node.realEur, 'eur', language);
  return t(node.costState === 'elsewhere' ? 'cost.elsewhere' : 'cost.none');
}
import { InfoButton } from './InfoButton';
import { Value } from './Value';
import { useView } from './ViewContext';
import { MeasureCards } from './MeasureCards';

/** Right-hand panel for every level below the overview (generic drilldown). */
export function DrillPanel({ nodeId }: { nodeId: string }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { model, unit, year, method } = useView();
  const node = model.nodes.get(nodeId);

  if (!node) {
    return (
      <aside className="drill-panel">
        <p className="muted">{t('panel.noValue', { year })}</p>
        <HistoryBars nodeId={nodeId} />
      </aside>
    );
  }

  const parent = node.parentId ? model.nodes.get(node.parentId) : null;
  const value = nodeValue(node, unit);
  const parentValue = parent ? nodeValue(parent, unit) : 0;
  const share = parent && parentValue !== 0 && parent.kind !== 'total' ? value / parentValue : parent?.kind === 'total' && parentValue !== 0 ? value / parentValue : null;
  const children = visibleChildren(model, node, unit);
  const lines = directLines(model, node);
  const scope = scopeOf(model, node);
  const quantity = quantityOf(model, node);

  const eyebrow = eyebrowOf(model, node, label, t, method);

  return (
    <aside className="drill-panel" data-scope={scope ?? dominantScope(model, node) ?? 'mixed'}>
      <div className="eyebrow">
        <span className="scope-dot" aria-hidden /> {eyebrow}
      </div>
      <h2 className="drill-title">{label(node.labelKey)}</h2>
      <div className="drill-value-row">
        {unit === 'eur' && !hasRealCost(node) ? (
          <span className="value drill-value value-note">{euroText(node, language, t)}</span>
        ) : (
          <Value value={value} unit={unit} className="drill-value" />
        )}
        <InfoButton target={{ kind: 'node', nodeId: node.id, unit }} />
      </div>
      {unit === 'eur' && !hasRealCost(node) && (
        <div className="muted drill-share">{t(node.costState === 'elsewhere' ? 'cost.elsewhereNote' : 'cost.noneNote')}</div>
      )}
      {share !== null && parent && share < 0.9995 && !(unit === 'eur' && !hasRealCost(node)) && (
        <div className="muted drill-share">
          {t('panel.share', { pct: formatPercent(share, language), parent: label(parent.labelKey) })}
        </div>
      )}

      <div className="stat-tiles">
        {quantity && (
          <div className="stat-tile">
            <span className="eyebrow">{t('panel.quantity')}</span>
            <strong>{formatQuantity(quantity.value, quantity.unit, language)}</strong>
          </div>
        )}
        <div className="stat-tile">
          <span className="eyebrow">{unit === 'co2e' ? t('panel.energyCost') : t('unit.co2e')}</span>
          <strong className="with-info">
            {unit === 'co2e' && !hasRealCost(node) ? (
              <span className="stat-note">{euroText(node, language, t)}</span>
            ) : unit === 'co2e' ? (
              euroText(node, language, t)
            ) : (
              formatValueText(node.co2eKg, 'co2e', language)
            )}
            <InfoButton target={{ kind: 'node', nodeId: node.id, unit: unit === 'co2e' ? 'eur' : 'co2e' }} />
          </strong>
        </div>
        <div className="stat-tile">
          <span className="eyebrow">{t('panel.shadow')}</span>
          <strong className="with-info">
            {formatValueText(node.shadowEur, 'eur', language)}
            <InfoButton target={{ kind: 'shadow', nodeId: node.id }} />
          </strong>
        </div>
      </div>

      {children.length > 0 && (
        <section className="drill-section">
          <h3 className="eyebrow">{t('panel.parts')}</h3>
          <ul className="child-list">
            {children.map((c) => (
              <ChildRow key={c.id} model={model} node={c} parentNode={node} unit={unit} />
            ))}
          </ul>
        </section>
      )}

      {unit === 'co2e' && lines.length > 0 && (
        <section className="drill-section">
          <h3 className="eyebrow">{t('panel.calc')}</h3>
          {lines.map((l) => (
            <EmissionCalc key={l.id} line={l} />
          ))}
        </section>
      )}

      {unit === 'eur' && (node.kind === 'source' || node.kind === 'extra' || node.kind === 'asset') && (
        <section className="drill-section">
          <h3 className="eyebrow">{t('panel.calcCost')}</h3>
          <CostCalc model={model} node={node} />
        </section>
      )}

      <section className="drill-section">
        <h3 className="eyebrow">{t('panel.history')}</h3>
        <HistoryBars nodeId={node.id} />
        {unit === 'co2e' && <MonthBars model={model} node={node} />}
      </section>

      <MeasureCards model={model} node={node} />
    </aside>
  );
}

function eyebrowOf(
  model: YearModel,
  node: DrillNode,
  label: (k: string) => string,
  t: ReturnType<typeof useLanguage>['t'],
  method: string,
): string {
  const parts: string[] = [];
  const scope = scopeOf(model, node);
  if (scope !== null) parts.push(t('panel.scopes', { scope }));
  if (scope === 2 && method === 'market') parts.push(t('method.market'));
  if (node.categoryCode && node.kind !== 'category') parts.push(label(`ghg.${node.categoryCode}`));
  if (node.kind === 'asset' && scope === null) {
    const scopes = [...new Set(node.childIds.map((id) => model.nodes.get(id)?.scope))].filter(Boolean);
    parts.push(scopes.map((s) => `Scope ${s}`).join(' + '));
  }
  return parts.join(' · ');
}

/** Quantity of a node if all its emission lines share one stream and unit (e.g. MWh gas of the furnace). */
function quantityOf(model: YearModel, node: DrillNode): { value: number; unit: string } | null {
  const target = node.kind === 'asset' ? model.nodes.get(node.childIds[0]!) : node;
  if (!target) return null;
  const lines: Explanation[] = [];
  const walk = (n: DrillNode) => {
    if (n.emission?.emissionLine) lines.push(n.emission);
    for (const id of n.childIds) walk(model.nodes.get(id)!);
  };
  walk(target);
  if (lines.length === 0) return null;
  const units = new Set(lines.map((l) => l.emissionLine!.quantityUnit));
  if (units.size !== 1) return null;
  // one physical quantity per stream: several factor lines of one stream (e.g. supplier split) add up
  const byStreamFactor = new Map<string, number>();
  for (const l of lines) {
    const el = l.emissionLine!;
    const k = `${el.streamId}|${el.allocation?.subStreamId ?? ''}`;
    byStreamFactor.set(k, (byStreamFactor.get(k) ?? 0) + el.quantity);
  }
  return { value: [...byStreamFactor.values()].reduce((s, v) => s + v, 0), unit: [...units][0]! };
}

function ChildRow({ model, node, parentNode, unit }: { model: YearModel; node: DrillNode; parentNode: DrillNode; unit: ValueUnit }) {
  const { language, t } = useLanguage();
  const { label } = useData();
  const { openNode } = useView();
  const v = nodeValue(node, unit);
  const pv = nodeValue(parentNode, unit);
  const share = pv !== 0 ? Math.max(0, Math.min(1, v / pv)) : 0;
  const name =
    parentNode.kind === 'asset'
      ? `${t('panel.scopes', { scope: node.scope ?? '' })} · ${label(`ghg.${node.categoryCode}`)}`
      : label(node.labelKey);
  const hasMore = node.childIds.some((id) => model.nodes.get(id)?.kind !== 'line') || directLines(model, node).length > 0 || node.kind === 'extra';
  return (
    <li className="child-row" data-scope={node.scope ?? parentNode.scope ?? 'mixed'}>
      <button type="button" className="child-open" onClick={() => openNode(node.id)} disabled={!hasMore}>
        <span className="child-name">{name}</span>
        <span className="child-bar">
          <span className="child-bar-fill" style={{ width: `${share * 100}%` }} />
        </span>
        <span className="child-value">
          {unit === 'eur' && !hasRealCost(node)
            ? euroText(node, language, t)
            : unit === 'eur' && Math.abs(v) < 0.5
              ? `${formatValueText(node.shadowEur, 'eur', language)} ${t('kpi.shadow')}`
              : formatValueText(v, unit, language)}
        </span>
        <span className="child-chevron" aria-hidden>
          ›
        </span>
      </button>
      <InfoButton target={{ kind: 'node', nodeId: node.id, unit }} />
    </li>
  );
}

/** Quantity × factor = result, for one emission line. */
export function EmissionCalc({ line }: { line: DrillNode }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { openLibrary } = useView();
  const el = line.emission!.emissionLine!;
  const q = el.quality;
  const total = q.measured + q.calculated + q.estimated || 1;
  const main = (['measured', 'calculated', 'estimated'] as const).reduce((a, b) => (q[b] > q[a] ? b : a), 'measured');
  const p = el.factor.provenance;
  const source =
    p.kind === 'adjusted'
      ? t('calc.adjusted')
      : p.kind === 'contract'
        ? t('calc.contract')
        : p.kind === 'fallback'
          ? t('calc.fallback')
          : `${p.publisher ?? ''} ${p.validYear ?? ''}`.trim();
  const factorDigits = el.co2ePerUnit >= 100 ? 0 : el.co2ePerUnit >= 1 ? 2 : 4;
  return (
    <div className="calc">
      <div className="calc-label">
        {label(line.labelKey)}
        {el.allocation && <span className="muted"> · {t(el.allocation.kind === 'sub_meter' ? 'calc.subMeter' : 'calc.remainder')}</span>}
      </div>
      <div className="calc-row">
        <div className="calc-box">
          <strong>{formatQuantity(el.quantityInFactorUnit, el.factorUnit, language)}</strong>
          <span>
            {t(`calc.${main}`)}
            {q[main] / total < 0.995 ? ` ${formatPercent(q[main] / total, language)}` : ''}
          </span>
        </div>
        <span className="calc-op">×</span>
        <div className="calc-box">
          <strong>
            {formatNumberPlain(el.co2ePerUnit, language, factorDigits)} kg/{el.factorUnit}
          </strong>
          <span>{t('calc.factor', { source })}</span>
        </div>
        <span className="calc-op">=</span>
        <div className="calc-box calc-result">
          <strong>{formatValueText(line.co2eKg, 'co2e', language)}</strong>
          <InfoButton target={{ kind: 'node', nodeId: line.id, unit: 'co2e' }} />
        </div>
      </div>
      {p.kind !== 'contract' && (
        <button type="button" className="link-btn" onClick={() => openLibrary(el.factor.code)}>
          {t('lib.infoLink')}
        </button>
      )}
    </div>
  );
}

/** Real cost lines (quantity × price) of a node plus the shadow line. */
function CostCalc({ model, node }: { model: YearModel; node: DrillNode }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const parts = node.kind === 'asset' ? node.childIds.map((id) => model.nodes.get(id)!) : [node];
  const lines = parts.flatMap((p) => p.costLines);
  return (
    <>
      {lines.length === 0 && (
        <p className="muted">{t(node.costState === 'own' && Math.abs(node.realEur) >= 0.5 ? 'calc.costBelow' : 'calc.noCost')}</p>
      )}
      {lines.map((l) => {
        const c = l.costLine!;
        return (
          <div key={l.id} className="calc">
            <div className="calc-label">{label(l.labelKey)}</div>
            <div className="calc-row">
              <div className="calc-box">
                <strong>{formatQuantity(c.basisQuantity, c.basisUnit, language)}</strong>
              </div>
              <span className="calc-op">×</span>
              <div className="calc-box">
                <strong>
                  {formatNumberPlain(c.unitPriceEur, language, c.unitPriceEur < 1 ? 4 : 2)} €/{c.basisUnit}
                </strong>
              </div>
              <span className="calc-op">=</span>
              <div className="calc-box calc-result">
                <strong>{formatValueText(l.value, 'eur', language)}</strong>
              </div>
            </div>
          </div>
        );
      })}
      <div className="calc calc-shadow">
        <div className="calc-label">
          {t('panel.shadow')} <span className="muted">· {t('calc.shadowNote')}</span>
        </div>
        <div className="calc-row">
          <div className="calc-box">
            <strong>{formatValueText(node.co2eKg, 'co2e', language)}</strong>
          </div>
          <span className="calc-op">×</span>
          <div className="calc-box">
            <strong>{formatNumberPlain(model.internalPriceEurPerT, language)} €/t</strong>
          </div>
          <span className="calc-op">=</span>
          <div className="calc-box calc-result">
            <strong>{formatValueText(node.shadowEur, 'eur', language)}</strong>
            <InfoButton target={{ kind: 'shadow', nodeId: node.id }} />
          </div>
        </div>
      </div>
    </>
  );
}

/** One bar per year; tapping a bar switches the year. */
function HistoryBars({ nodeId }: { nodeId: string }) {
  const { language } = useLanguage();
  const { data, model: getModel } = useData();
  const { unit, year, method, setYear } = useView();
  const values = data.years.map((y) => {
    const n = getModel(y, method)?.nodes.get(nodeId);
    return { year: y, value: n ? nodeValue(n, unit) : 0 };
  });
  const max = Math.max(...values.map((v) => Math.abs(v.value)), 1);
  return (
    <div className="history">
      {values.map((v) => (
        <button key={v.year} type="button" className={`history-bar ${v.year === year ? 'is-current' : ''}`} onClick={() => setYear(v.year)}>
          <span className="history-value">{formatValueText(v.value, unit, language)}</span>
          <span className="history-track">
            <span className="history-fill" style={{ height: `${(Math.abs(v.value) / max) * 100}%` }} />
          </span>
          <span className="history-year">{v.year}</span>
        </button>
      ))}
    </div>
  );
}

function MonthBars({ model, node }: { model: YearModel; node: DrillNode }) {
  const { t, language } = useLanguage();
  const months = monthlyCo2e(model, node);
  if (months.length < 2) return null;
  const max = Math.max(...months.map((m) => Math.abs(m.value)), 1);
  return (
    <div className="months" aria-label={t('panel.months', { year: model.year })}>
      <span className="eyebrow">{t('panel.months', { year: model.year })}</span>
      <div className="months-bars">
        {months.map((m) => (
          <span
            key={m.month}
            className="month-bar"
            title={`${m.month}: ${formatValueText(m.value, 'co2e', language)}`}
            style={{ height: `${(Math.abs(m.value) / max) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}
