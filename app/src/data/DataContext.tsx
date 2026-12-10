import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Scope2Method } from '@sustainability/core';
import dataUrl from './demo-data.json?url';
import { parseAppData, type AppData } from './appData';
import { buildYearModel, type YearModel } from '../model/drill';
import { chem } from '../model/format';

/** Display form of names from data: CO₂ with subscript, percent as "42 %" (de, no-break space) or "42%" (en). */
function tidy(text: string, language: 'de' | 'en'): string {
  return chem(text).replace(/(\d) %/g, language === 'en' ? '$1%' : '$1\u00a0%');
}
import { DATA_LABELS } from '../i18n/dataLabels';
import { useLanguage } from '../i18n/LanguageContext';
import { translate } from '../i18n/translate';
import type { TextKey } from '../i18n/de';
import { kioskConfig } from '../config';
import {
  approvedForCore,
  check,
  loadState,
  reduce,
  saveState,
  type AdjustmentAction,
  type AdjustmentError,
  type AdjustmentState,
} from '../library/adjustments';
import { applyAdjustments } from '../library/effectiveData';

interface DataContextValue {
  /** Snapshot with the approved kiosk adjustments applied (latest year recalculated). */
  data: AppData;
  /** Snapshot as exported, without kiosk adjustments. */
  baseData: AppData;
  /** Kiosk factor adjustments and their log (AP17). */
  adjustments: AdjustmentState;
  /** Runs an adjustment action; returns why it was refused, or null. */
  adjust: (action: AdjustmentAction) => AdjustmentError | null;
  /** Drill model of one year and Scope-2 method (built once, then cached). */
  model: (year: number, method: Scope2Method) => YearModel | null;
  /** Label for data keys (source.*, ghg.*, measure.* ...) in the current language. */
  label: (key: string) => string;
}

const DataContext = createContext<DataContextValue | null>(null);

type LoadState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: AppData };

export function DataProvider({ children }: { children: ReactNode }) {
  const { language, t } = useLanguage();
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    fetch(dataUrl)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => !cancelled && setState({ status: 'ready', data: parseAppData(json) }))
      .catch((e: unknown) => !cancelled && setState({ status: 'error', message: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, []);

  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const [adjustments, setAdjustments] = useState<AdjustmentState>(() => loadState(storage));
  const adjRef = useRef(adjustments);
  adjRef.current = adjustments;
  const adjust = useCallback(
    (action: AdjustmentAction) => {
      const error = check(adjRef.current, action, kioskConfig.adjustmentFourEyes);
      if (error) return error;
      const next = reduce(adjRef.current, action, kioskConfig.adjustmentFourEyes);
      adjRef.current = next;
      setAdjustments(next);
      saveState(storage, next);
      return null;
    },
    [storage],
  );

  const baseData = state.status === 'ready' ? state.data : null;
  const approved = useMemo(() => approvedForCore(adjustments), [adjustments]);
  const data = useMemo(() => (baseData ? applyAdjustments(baseData, approved) : null), [baseData, approved]);
  const cache = useMemo(() => new Map<string, YearModel>(), [data]);
  const model = useCallback(
    (year: number, method: Scope2Method) => {
      if (!data) return null;
      const key = `${year}|${method}`;
      let m = cache.get(key);
      if (!m) {
        const yd = data.yearData.find((y) => y.year === year);
        if (!yd) return null;
        m = buildYearModel(data, yd, method);
        cache.set(key, m);
      }
      return m;
    },
    [data, cache],
  );

  const label = useCallback(
    (key: string) => {
      // names from the database and the core use plain "CO2"; the kiosk shows CO₂ (display only)
      const fromDb = data?.translations[language]?.[key];
      if (fromDb) return tidy(fromDb, language);
      const fromData = DATA_LABELS[language][key];
      if (fromData) return tidy(fromData, language);
      return translate(language, key as TextKey) ?? key;
    },
    [data, language],
  );

  const value = useMemo(
    () => (data && baseData ? { data, baseData, adjustments, adjust, model, label } : null),
    [data, baseData, adjustments, adjust, model, label],
  );

  if (state.status === 'loading') return <div className="loading">{t('loading')}</div>;
  if (state.status === 'error' || !value)
    return (
      <div className="loading">
        {t('loading.error')} {state.status === 'error' ? state.message : ''}
      </div>
    );
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
