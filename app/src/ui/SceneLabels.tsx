import { useData } from '../data/DataContext';
import { assetValueWithin, dominantScope, hasRealCost, labelSetFor, nodeValue } from '../model/drill';
import { LABEL_SETS, SCENE_ASSETS, assetByAnchor } from '../model/sceneAssets';
import { formatValueText } from '../model/format';
import { useLanguage } from '../i18n/LanguageContext';
import { useView } from './ViewContext';

/**
 * Values at the objects of the 3D plant (Layout A). The label set follows the
 * level: overview, or the finer objects of one scope. Positions are written by
 * LabelProjector inside the 3D canvas.
 */
export function SceneLabels({ elements, hidden, attract = false }: { elements: Map<string, HTMLElement>; hidden: boolean; attract?: boolean }) {
  const { language, t } = useLanguage();
  const { label } = useData();
  const { model, unit, current, openNode } = useView();
  // idle tour: fixed set of the main places, values of the whole object, CO2e and Euro in turn
  const set = attract ? 'attract' : labelSetFor(model, current);
  const context = current && current.kind !== 'asset' && current.kind !== 'extra' && current.kind !== 'line' ? current : model.root;
  const activeAnchor = current?.kind === 'asset' ? current.id.slice('asset:'.length) : null;
  const activeSource = current?.sourceCode ?? null;

  // the opened object always keeps its label, even if it is not part of the level's set (AP10)
  const opened = activeAnchor ?? (activeSource ? SCENE_ASSETS.find((a) => a.sources.length === 1 && a.sources[0] === activeSource)?.anchor : null);
  const anchors = opened && !LABEL_SETS[set].includes(opened) ? [...LABEL_SETS[set], opened] : LABEL_SETS[set];
  const labels = anchors.flatMap((anchor) => {
    const asset = assetByAnchor.get(anchor)!;
    // inside a scope or deeper: only the values within that part of the tree
    const whole = set === 'overview' || set === 'attract';
    const v = assetValueWithin(model, anchor, whole ? model.root : context);
    if (!v) return [];
    const value = nodeValue(v, attract ? 'co2e' : unit);
    if (Math.abs(value) < 0.5 && !(unit === 'eur' && v.shadowEur > 0.5)) return [];
    const node = model.nodes.get(`asset:${anchor}`);
    const scope = whole ? (node ? dominantScope(model, node) : null) : (Number(set.slice(5)) as 1 | 2 | 3);
    const active = !attract && (anchor === activeAnchor || (activeSource !== null && asset.sources.includes(activeSource)));
    // inside a scope an object with several sources may show only one of them: name that source (e.g. "Heizung Lager")
    const codes = new Set(v.parts.map((p) => p.sourceCode));
    const name = !whole && asset.sources.length > 1 && codes.size === 1 ? label(v.parts[0]!.labelKey) : label(asset.labelKey);
    const euro = hasRealCost(v) ? formatValueText(v.realEur, 'eur', language) : `${formatValueText(v.shadowEur, 'eur', language)} ${t('kpi.shadow')}`;
    const text =
      unit === 'eur' ? (Math.abs(v.realEur) < 0.5 ? `${formatValueText(v.shadowEur, 'eur', language)} ${t('kpi.shadow')}` : euro) : formatValueText(value, unit, language);
    return [{ anchor, asset, name, text, tonnes: formatValueText(v.co2eKg, 'co2e', language), euro, scope, active }];
  });
  const anyActive = labels.some((l) => l.active);

  return (
    <div className={`scene-labels ${hidden ? 'is-hidden' : ''} ${attract ? 'is-attract' : ''}`} aria-hidden={hidden || attract}>
      {labels.map((l) => (
        <div
          key={l.anchor}
          className="scene-label-anchor"
          ref={(el) => {
            if (el) elements.set(l.anchor, el);
            else elements.delete(l.anchor);
          }}
        >
          <button
            type="button"
            className={[
              'scene-label',
              l.asset.edge ? 'is-edge' : '',
              l.active ? 'is-active' : anyActive ? 'is-dimmed' : '',
            ].join(' ')}
            data-scope={l.scope ?? 'mixed'}
            onClick={() => openNode(`asset:${l.anchor}`)}
            tabIndex={hidden || attract ? -1 : 0}
          >
            <span className="scope-dot" aria-hidden />
            <span className="scene-label-name">{l.name}</span>
            {attract ? (
              <span className="scene-label-value scene-label-alt">
                <span className="alt-t">{l.tonnes}</span>
                <span className="alt-eur">{l.euro}</span>
              </span>
            ) : (
              <span className="scene-label-value">{l.text}</span>
            )}
          </button>
          <span className="scene-label-pin" aria-hidden />
        </div>
      ))}
    </div>
  );
}
