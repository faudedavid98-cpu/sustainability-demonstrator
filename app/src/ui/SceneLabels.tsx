import { useData } from '../data/DataContext';
import { assetValueWithin, dominantScope, labelSetFor, nodeValue } from '../model/drill';
import { LABEL_SETS, SCENE_ASSETS, assetByAnchor } from '../model/sceneAssets';
import { formatValueText } from '../model/format';
import { useLanguage } from '../i18n/LanguageContext';
import { useView } from './ViewContext';

/**
 * Values at the objects of the 3D plant (Layout A). The label set follows the
 * level: overview, or the finer objects of one scope. Positions are written by
 * LabelProjector inside the 3D canvas.
 */
export function SceneLabels({ elements, hidden }: { elements: Map<string, HTMLElement>; hidden: boolean }) {
  const { language, t } = useLanguage();
  const { label } = useData();
  const { model, unit, current, openNode } = useView();
  const set = labelSetFor(model, current);
  const context = current && current.kind !== 'asset' && current.kind !== 'extra' && current.kind !== 'line' ? current : model.root;
  const activeAnchor = current?.kind === 'asset' ? current.id.slice('asset:'.length) : null;
  const activeSource = current?.sourceCode ?? null;

  // the opened object always keeps its label, even if it is not part of the level's set (AP10)
  const opened = activeAnchor ?? (activeSource ? SCENE_ASSETS.find((a) => a.sources.length === 1 && a.sources[0] === activeSource)?.anchor : null);
  const anchors = opened && !LABEL_SETS[set].includes(opened) ? [...LABEL_SETS[set], opened] : LABEL_SETS[set];
  const labels = anchors.flatMap((anchor) => {
    const asset = assetByAnchor.get(anchor)!;
    // inside a scope or deeper: only the values within that part of the tree
    const v = assetValueWithin(model, anchor, set === 'overview' ? model.root : context);
    if (!v) return [];
    const value = nodeValue(v, unit);
    if (Math.abs(value) < 0.5 && !(unit === 'eur' && v.shadowEur > 0.5)) return [];
    const node = model.nodes.get(`asset:${anchor}`);
    const scope = set === 'overview' ? (node ? dominantScope(model, node) : null) : (Number(set.slice(5)) as 1 | 2 | 3);
    const active = anchor === activeAnchor || (activeSource !== null && asset.sources.includes(activeSource));
    return [{ anchor, asset, value, shadow: v.shadowEur, scope, active }];
  });
  const anyActive = labels.some((l) => l.active);

  return (
    <div className={`scene-labels ${hidden ? 'is-hidden' : ''}`} aria-hidden={hidden}>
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
            tabIndex={hidden ? -1 : 0}
          >
            <span className="scope-dot" aria-hidden />
            <span className="scene-label-name">{label(l.asset.labelKey)}</span>
            <span className="scene-label-value">
              {unit === 'eur' && Math.abs(l.value) < 0.5
                ? `${formatValueText(l.shadow, 'eur', language)} ${t('kpi.shadow')}`
                : formatValueText(l.value, unit, language)}
            </span>
          </button>
          <span className="scene-label-pin" aria-hidden />
        </div>
      ))}
    </div>
  );
}
