import { renderExplanation, renderScenarioExplanation, type Issue, type ScenarioExplanation } from '@sustainability/core';
import { useData } from '../data/DataContext';
import { useLanguage } from '../i18n/LanguageContext';
import type { TextKey } from '../i18n/de';
import { directLines, hasRealCost, nodeValue, visibleChildren, type DrillNode, type ValueUnit } from '../model/drill';
import { chem, formatNumberPlain, formatPercent, formatValueText } from '../model/format';
import type { InfoTarget } from './InfoContext';
import { useView } from './ViewContext';

/**
 * The info sheet behind every "i": what the value is made of and how it is
 * calculated, down to quantity × factor with source. Texts come from the
 * derivation of the calculation core; the sheet only lays them out.
 */
export function InfoSheet({ target, onClose }: { target: InfoTarget; onClose: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="info-backdrop" onClick={onClose} role="presentation">
      <div className="info-sheet" role="dialog" aria-modal aria-label={t('info.title')} onClick={(e) => e.stopPropagation()}>
        <div className="info-head">
          <span className="eyebrow">{t('info.title')}</span>
          <button type="button" className="btn btn-small" onClick={onClose}>
            {t('info.close')}
          </button>
        </div>
        <div className="info-body">
          {target.kind === 'node' && <NodeInfo nodeId={target.nodeId} unit={target.unit} />}
          {target.kind === 'shadow' && <ShadowInfo nodeId={target.nodeId} />}
          {target.kind === 'scenario' && <ScenarioInfo explanation={target.explanation} title={target.title} note={target.note} />}
          {target.kind === 'scenarioCosts' && <ScenarioCostInfo year={target.year} />}
        </div>
        <p className="info-foot muted">{t('info.deterministic')}</p>
      </div>
    </div>
  );
}

function titleOf(node: DrillNode, label: (k: string) => string, parent: DrillNode | null | undefined): string {
  if (parent?.kind === 'asset' || (node.kind === 'source' && node.categoryCode && parent?.kind !== 'category' && parent?.kind !== 'source'))
    return `${label(node.labelKey)} · ${label(`ghg.${node.categoryCode}`)}`;
  return label(node.labelKey);
}

function NodeInfo({ nodeId, unit }: { nodeId: string; unit: ValueUnit }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { model, mode } = useView();
  const node = model.nodes.get(nodeId);
  if (!node) return <p>{t('panel.noValue', { year: model.year })}</p>;
  const value = nodeValue(node, unit);
  const children = visibleChildren(model, node, unit);
  const lines = directLines(model, node);
  const parent = node.parentId ? model.nodes.get(node.parentId) : null;
  const presenter = mode === 'presenter';

  // derivation text of the core for a single line
  const lineText = (n: DrillNode): string[] => {
    if (!n.emission) return [];
    const all = renderExplanation(n.emission, language, label).map(chem);
    if (presenter) return all;
    // visitor: quantity, factor and result, without gas details
    const gasHead = language === 'de' ? 'Treibhausgase:' : 'Greenhouse gases:';
    const resultHead = language === 'de' ? 'Ergebnis:' : 'Result:';
    const gi = all.findIndex((l) => l === gasHead);
    const ri = all.findIndex((l) => l.startsWith(resultHead));
    const short = gi >= 0 && ri > gi ? [...all.slice(0, gi), ...all.slice(ri)] : all;
    // visitor: source without the list of database ids (they stay in the presenter mode and the library)
    return short.map((l) => l.replace(/\s*\((?:[^()]*\bID\b[^()]*)\)\s*$/, ''));
  };
  const count = children.length + (unit === 'co2e' ? lines.length : 0);
  const noCost = unit === 'eur' && !hasRealCost(node);

  return (
    <>
      <h2 className="info-title">{titleOf(node, label, parent)}</h2>
      <div className="info-value">
        {noCost ? t(node.costState === 'elsewhere' ? 'cost.elsewhere' : 'cost.none') : formatValueText(value, unit, language)}
        {unit === 'co2e' ? ' CO₂e' : ''}
      </div>
      {noCost && <p className="muted">{t(node.costState === 'elsewhere' ? 'cost.elsewhereNote' : 'cost.noneNote')}</p>}

      {unit === 'co2e' && node.kind === 'line' && (
        <>
          <pre className="derivation">{lineText(node).join('\n')}</pre>
          <LibraryLink line={node} />
        </>
      )}

      {count > 0 && node.kind !== 'line' && !noCost && (
        <>
          <h3 className="eyebrow">{count === 1 ? t('info.sum1') : t('info.sum', { n: count })}</h3>
          <table className="info-table">
            <tbody>
              {children.map((c) => (
                <tr key={c.id}>
                  <td>{node.kind === 'asset' ? `Scope ${c.scope} · ${label(`ghg.${c.categoryCode}`)}` : label(c.labelKey)}</td>
                  <td className="num">
                    {unit === 'eur' && !hasRealCost(c) ? t(c.costState === 'elsewhere' ? 'cost.elsewhere' : 'cost.none') : formatValueText(nodeValue(c, unit), unit, language)}
                  </td>
                  <td className="num muted">{value !== 0 ? formatPercent(nodeValue(c, unit) / value, language, 1) : ''}</td>
                </tr>
              ))}
              {unit === 'co2e' &&
                lines.map((l) => (
                  <tr key={l.id}>
                    <td>{label(l.labelKey)}</td>
                    <td className="num">{formatValueText(l.co2eKg, 'co2e', language)}</td>
                    <td className="num muted">{value !== 0 ? formatPercent(l.co2eKg / value, language, 1) : ''}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}

      {unit === 'co2e' && lines.length > 0 && (
        <>
          <h3 className="eyebrow">{t('panel.calc')}</h3>
          {lines.map((l) => (
            <div key={l.id}>
              <pre className="derivation">{lineText(l).join('\n')}</pre>
              <LibraryLink line={l} />
            </div>
          ))}
        </>
      )}

      {unit === 'eur' && node.costLines.length > 0 && (
        <>
          <h3 className="eyebrow">{t('panel.calcCost')}</h3>
          <pre className="derivation">
            {node.costLines.map((l) => chem(`${label(l.labelKey)}: ${renderExplanation(l, language, label).join(' ')}`)).join('\n')}
          </pre>
        </>
      )}

      {unit === 'eur' && (
        <p className="muted">
          + {t('panel.shadow')}: {formatValueText(node.shadowEur, 'eur', language)} ({t('calc.shadowNote')})
        </p>
      )}

      <Notes issues={node.emission?.notes ?? []} presenter={presenter} />
    </>
  );
}

/** Jump from a calculation line to its factor in the library (AP17). */
function LibraryLink({ line }: { line: DrillNode }) {
  const { t } = useLanguage();
  const { openLibrary } = useView();
  const f = line.emission?.emissionLine?.factor;
  if (!f || f.provenance.kind === 'contract') return null;
  return (
    <button type="button" className="link-btn" onClick={() => openLibrary(f.code)}>
      {t('lib.infoLink')}
    </button>
  );
}

function ShadowInfo({ nodeId }: { nodeId: string }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { model } = useView();
  const node = model.nodes.get(nodeId);
  if (!node) return null;
  return (
    <>
      <h2 className="info-title">
        {t('panel.shadow')} · {label(node.labelKey)}
      </h2>
      <div className="info-value">{formatValueText(node.shadowEur, 'eur', language)}</div>
      <pre className="derivation">
        {t('calc.shadowLine', {
          t: formatNumberPlain(node.co2eKg / 1000, language, 1),
          price: formatNumberPlain(model.internalPriceEurPerT, language),
          value: formatValueText(node.shadowEur, 'eur', language),
        })}
      </pre>
      <p className="muted">{t('calc.shadowNote')}</p>
    </>
  );
}

function ScenarioInfo({ explanation, title, note }: { explanation: ScenarioExplanation; title?: string; note?: string }) {
  const { language } = useLanguage();
  const { label } = useData();
  const lines: string[] = [];
  const walk = (e: ScenarioExplanation, depth: number) => {
    const own = renderScenarioExplanation(e, language, label).map(chem);
    // aggregate nodes list their children themselves; show them one level deeper
    lines.push(...own.map((l) => `${'  '.repeat(depth)}${l}`));
    if (depth < 2) for (const c of e.children) if (c.children.length > 0 || c.line || c.costLine) walk(c, depth + 1);
  };
  walk(explanation, 0);
  const unit = explanation.unit;
  const v =
    unit === 'kg CO2e'
      ? `${formatValueText(explanation.value, 'co2e', language)} CO₂e`
      : unit === 'EUR'
        ? formatValueText(explanation.value, 'eur', language)
        : unit === 'EUR/t'
          ? `${formatNumberPlain(explanation.value, language)} €/t`
          : `${formatNumberPlain(explanation.value, language, 1)} ${language === 'de' ? 'Jahre' : 'years'}`;
  return (
    <>
      <h2 className="info-title">{title ?? label(explanation.labelKey)}</h2>
      <div className="info-value">{v}</div>
      {note && <p className="muted">{note}</p>}
      <pre className="derivation">{lines.join('\n')}</pre>
    </>
  );
}

function ScenarioCostInfo({ year }: { year: number }) {
  const { t, language } = useLanguage();
  const { label } = useData();
  const { scenario } = useView();
  const y = scenario.years.find((x) => x.year === year);
  const c = y?.costs;
  if (!c) return null;
  const rows: [string, number][] = [
    [label('cost.energy_work'), c.energyEur],
    [`${label('cost.carbon_market')} (${formatNumberPlain(c.carbonPriceEurPerT, language)} €/t)`, c.carbonEur],
    [label('cost.opex'), c.opexEur],
  ];
  const total = c.energyEur + c.carbonEur + c.opexEur;
  return (
    <>
      <h2 className="info-title">{t('scenario.costs', { year })}</h2>
      <div className="info-value">{formatValueText(total, 'eur', language)}</div>
      <table className="info-table">
        <tbody>
          {rows.map(([name, v]) => (
            <tr key={name}>
              <td>{name}</td>
              <td className="num">{formatValueText(v, 'eur', language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        + {t('panel.shadow')}: {formatValueText(c.shadowEur, 'eur', language)} ({t('calc.shadowNote')})
      </p>
    </>
  );
}

const VISITOR_NOTES = new Set(['factor_missing', 'rfi_applied', 'market_fallback_location']);

function Notes({ issues, presenter }: { issues: Issue[]; presenter: boolean }) {
  const { t } = useLanguage();
  const { label } = useData();
  const seen = new Set<string>();
  const texts: string[] = [];
  for (const i of issues) {
    if (!presenter && !VISITOR_NOTES.has(i.code)) continue;
    const key = `${i.code}|${JSON.stringify(i.params)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const params: Record<string, string | number> = { ...i.params };
    if (typeof params.code === 'string') params.code = label(`factor.${params.code}`);
    const textKey = `issue.${i.code}` as TextKey;
    const text = t(textKey, params);
    texts.push(chem(text === undefined ? t('issue.other', { code: i.code }) : text));
  }
  if (texts.length === 0) return null;
  return (
    <>
      <h3 className="eyebrow">{t('info.notes')}</h3>
      <ul className="notes">
        {texts.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </>
  );
}
