import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import type { Scope2Method } from '@sustainability/core';
import { AttractOverlay } from './attract/AttractOverlay';
import { attractStatements } from './attract/statements';
import { kioskConfig, type PresentationMode } from './config';
import { useData } from './data/DataContext';
import { FpsMeter } from './kiosk/FpsMeter';
import { startHeartbeat } from './kiosk/native';
import { ServiceExit } from './kiosk/ServiceExit';
import { useCornerTaps } from './kiosk/useCornerTaps';
import { useIdleTimer } from './kiosk/useIdleTimer';
import { useKioskGuards } from './kiosk/useKioskGuards';
import { useLanguage } from './i18n/LanguageContext';
import { DEFAULT_LANGUAGE, LANGUAGES } from './i18n/translate';
import type { ValueUnit } from './model/drill';
import { initialNavState, navReducer } from './navigation/navStack';
import { LibraryView } from './library/LibraryView';
import { ScenarioView } from './scenario/ScenarioView';
import { defaultScenarioState, runScenario, type ScenarioState } from './scenario/scenarioRun';
import { focusFor } from './scene/focus';
import { PlantScene } from './scene/PlantScene';
import { Breadcrumb } from './ui/Breadcrumb';
import { DrillPanel } from './ui/DrillPanel';
import { InfoContext, type InfoTarget } from './ui/InfoContext';
import { InfoSheet } from './ui/InfoSheet';
import { KpiBar } from './ui/KpiBar';
import { SceneLabels } from './ui/SceneLabels';
import { ViewContext, type ViewContextValue } from './ui/ViewContext';
import { ServiceInfo } from './update/ServiceInfo';
import { UpdateControl } from './update/UpdateControl';
import { useAppUpdate } from './update/useAppUpdate';
import brandLogo from './assets/ubineum-logo.svg';

const SCENARIO_LEVEL = 'scenario';
const LIBRARY_LEVEL = 'library';

export function App() {
  useKioskGuards();
  useEffect(() => startHeartbeat(), []);
  const { language, setLanguage, t } = useLanguage();
  const { data, model: getModel } = useData();

  const lastYear = data.years[data.years.length - 1]!;
  const [year, setYear] = useState(lastYear);
  const [unit, setUnit] = useState<ValueUnit>('co2e');
  const [method, setMethod] = useState<Scope2Method>(data.config.scope2TotalMethod);
  const [nav, dispatch] = useReducer(navReducer, initialNavState);
  const [mode, setMode] = useState<PresentationMode>('visitor');
  const [showFps, setShowFps] = useState(import.meta.env.DEV);
  const [info, setInfo] = useState<InfoTarget | null>(null);
  const [scenarioState, setScenarioState] = useState<ScenarioState>(() => defaultScenarioState(data));
  const [highlightMeasureId, setHighlightMeasureId] = useState<number | null>(null);
  const [libraryCode, setLibraryCode] = useState<string | null>(null);
  const appUpdate = useAppUpdate();
  const labelElements = useRef(new Map<string, HTMLElement>()).current;
  // Idle tour (AP10): start time of the tour, null while someone uses the kiosk. The kiosk starts in it (UX 2).
  const [attractSince, setAttractSince] = useState<number | null>(() => performance.now());

  const scenario = useMemo(() => runScenario(data, scenarioState), [data, scenarioState]);
  const model = getModel(year, method)!;
  const top = nav.stack[nav.stack.length - 1];
  const onScenario = top?.id === SCENARIO_LEVEL;
  const onLibrary = top?.id === LIBRARY_LEVEL;
  const onFull = onScenario || onLibrary;
  const current = top && !onFull ? (model.nodes.get(top.id) ?? null) : null;

  const focus = useMemo(
    () => focusFor(model, onFull ? null : current, window.innerWidth / Math.max(1, window.innerHeight)),
    [model, current, onFull],
  );

  // Key statements of the tour: latest year, default method and the default plan (decision AP10).
  const statements = useMemo(() => {
    const latest = getModel(lastYear, data.config.scope2TotalMethod);
    const first = getModel(data.years[0]!, data.config.scope2TotalMethod);
    return latest ? attractStatements(latest, first, runScenario(data, defaultScenarioState(data))) : [];
  }, [data, getModel, lastYear]);

  const goHome = useCallback(() => dispatch({ type: 'home' }), []);

  const resetAll = useCallback(() => {
    goHome();
    setInfo(null);
    setYear(lastYear);
    setUnit('co2e');
    setLanguage(DEFAULT_LANGUAGE);
  }, [goHome, lastYear, setLanguage]);

  // Visitor mode: back to the start after the idle time. Presenter mode stays (UX 2).
  useIdleTimer(kioskConfig.idleTimeoutSeconds * 1000, () => {
    if (mode !== 'visitor') return;
    resetAll();
    // the service overlay (FPS meter, maintenance exit) must not stay open for visitors
    if (!import.meta.env.DEV) setShowFps(false);
    setAttractSince(performance.now());
  });
  const exitAttract = useCallback(() => setAttractSince(null), []);

  const toggleFps = useCallback(() => setShowFps((v) => !v), []);
  const onFpsCorner = useCornerTaps(kioskConfig.fpsToggleTaps, kioskConfig.fpsToggleWindowMs, toggleFps);

  // Hidden gesture (decision AP2): tap the bottom-right corner 3× quickly.
  const togglePresenter = useCallback(() => {
    if (mode === 'presenter') {
      setMethod(data.config.scope2TotalMethod);
      setScenarioState(defaultScenarioState(data));
      dispatch({ type: 'home' });
      setMode('visitor');
    } else {
      setAttractSince(null);
      setMode('presenter');
    }
  }, [data, mode]);
  const onPresenterCorner = useCornerTaps(kioskConfig.presenterToggleTaps, kioskConfig.presenterToggleWindowMs, togglePresenter);

  const openNode = useCallback(
    (nodeId: string) => {
      const node = model.nodes.get(nodeId);
      if (!node) return;
      // an object with only one part opens that part directly
      if (node.kind === 'asset' && node.childIds.length === 1) {
        const only = model.nodes.get(node.childIds[0]!)!;
        dispatch({ type: 'home' });
        dispatch({ type: 'push', level: { id: only.id, labelKey: node.labelKey } });
        return;
      }
      if (node.kind === 'asset') {
        dispatch({ type: 'home' });
        dispatch({ type: 'push', level: { id: node.id, labelKey: node.labelKey } });
        return;
      }
      const labelKey = current?.kind === 'asset' && node.categoryCode ? `ghg.${node.categoryCode}` : node.labelKey;
      // a category with exactly one part (e.g. cat. 1 → purchased goods) opens that part directly: no level with the same number twice
      let target = node;
      while (target.kind === 'category') {
        const parts = target.childIds.map((id) => model.nodes.get(id)!).filter((c) => c.kind !== 'line');
        if (parts.length !== 1 || parts.length !== target.childIds.length) break;
        target = parts[0]!;
      }
      dispatch({ type: 'push', level: { id: target.id, labelKey } });
    },
    [model, current],
  );

  const openScenarios = useCallback(
    (measureId?: number) => {
      setHighlightMeasureId(measureId ?? null);
      if (!onScenario) dispatch({ type: 'push', level: { id: SCENARIO_LEVEL, labelKey: 'scenario.open' } });
    },
    [onScenario],
  );

  const openLibrary = useCallback(
    (code?: string) => {
      setInfo(null);
      setLibraryCode(code ?? null);
      if (!onLibrary) dispatch({ type: 'push', level: { id: LIBRARY_LEVEL, labelKey: 'lib.title' } });
    },
    [onLibrary],
  );

  const view: ViewContextValue = {
    year,
    unit,
    method,
    mode,
    model,
    current,
    setYear,
    openNode,
    openScenarios,
    openLibrary,
    scenario,
    scenarioState,
    setScenarioState,
  };
  const infoValue = useMemo(() => ({ open: setInfo }), []);
  const depth = nav.stack.length;

  return (
    <ViewContext.Provider value={view}>
      <InfoContext.Provider value={infoValue}>
        <div
          className="kiosk"
          data-mode={mode}
          data-level={onScenario ? 'scenario' : onLibrary ? 'library' : depth === 0 ? 'overview' : 'detail'}
          data-attract={attractSince !== null ? 'on' : undefined}
          style={{ '--transition-ms': `${kioskConfig.transitionMs}ms` } as CSSProperties}
        >
          <PlantScene focus={focus} year={year} attractSince={attractSince} labelElements={labelElements} />
          <SceneLabels elements={labelElements} hidden={onFull} attract={attractSince !== null} />

          <header className="topbar">
            <div className="brand-logo">
              <img src={brandLogo} alt="ubineum" draggable={false} />
            </div>
            <button type="button" className="btn btn-home" onClick={goHome} disabled={depth === 0}>
              {t('nav.start')}
            </button>
            <Breadcrumb stack={nav.stack} onJump={(d) => dispatch({ type: 'jump', depth: d })} />
            <button type="button" className={onLibrary ? 'btn active' : 'btn'} onClick={() => openLibrary()}>
              {t('lib.open')}
            </button>
            <div className="switch" role="group" aria-label={t('year.label')}>
              {data.years.map((y) => (
                <button key={y} type="button" className={year === y ? 'btn active' : 'btn'} onClick={() => setYear(y)}>
                  {y}
                </button>
              ))}
            </div>
            <div className="switch" role="group" aria-label={t('unit.label')}>
              {(['co2e', 'eur'] as const).map((u) => (
                <button key={u} type="button" className={unit === u ? 'btn active' : 'btn'} onClick={() => setUnit(u)}>
                  {t(`unit.${u}`)}
                </button>
              ))}
            </div>
            <div className="switch" role="group" aria-label={t('language.label')}>
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className={language === lang ? 'btn active' : 'btn'}
                  onClick={() => setLanguage(lang)}
                  lang={lang}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>
          </header>

          {mode === 'presenter' && (
            <div className="presenter-bar">
              <span className="badge presenter-badge">{t('mode.badge')}</span>
              <div className="switch" role="group" aria-label={t('method.label')}>
                <span className="switch-label">{t('method.label')}</span>
                {(['location', 'market'] as const).map((m) => (
                  <button key={m} type="button" className={method === m ? 'btn btn-small active' : 'btn btn-small'} onClick={() => setMethod(m)}>
                    {t(`method.${m}`)}
                  </button>
                ))}
              </div>
              <button type="button" className={`btn btn-small ${onScenario ? 'active' : ''}`} onClick={() => openScenarios()}>
                {t('scenario.open')}
              </button>
              <UpdateControl {...appUpdate} />
              <button type="button" className="btn btn-small" onClick={togglePresenter}>
                {t('mode.exit')}
              </button>
            </div>
          )}

          <main className="content">
            {depth === 0 && <KpiBar />}
            {top && !onFull && (
              <div key={top.id} className={`view view-${nav.direction} view-panel`}>
                <DrillPanel nodeId={top.id} />
              </div>
            )}
            {onScenario && (
              <div className={`view view-${nav.direction} view-full`}>
                <ScenarioView highlightMeasureId={highlightMeasureId} />
              </div>
            )}
            {onLibrary && (
              <div className={`view view-${nav.direction} view-full`}>
                <LibraryView initialCode={libraryCode} />
              </div>
            )}
          </main>

          {depth > 0 && (
            <button type="button" className="btn btn-back" onClick={() => dispatch({ type: 'back' })}>
              ‹ {t('nav.back')}
            </button>
          )}

          {attractSince !== null && <AttractOverlay since={attractSince} statements={statements} onExit={exitAttract} />}

          {info && <InfoSheet target={info} onClose={() => setInfo(null)} />}

          {/* Hidden service corner top-left: tap 5× quickly to toggle the FPS meter. */}
          <div className="service-corner" onPointerDown={onFpsCorner} aria-hidden />
          {/* Hidden presenter corner bottom-right: tap 3× quickly (decision AP2). */}
          <div className="presenter-corner" onPointerDown={onPresenterCorner} aria-hidden />
          {showFps && <FpsMeter />}
          {showFps && <ServiceExit />}
          {showFps && <ServiceInfo {...appUpdate} />}
        </div>
      </InfoContext.Provider>
    </ViewContext.Provider>
  );
}
