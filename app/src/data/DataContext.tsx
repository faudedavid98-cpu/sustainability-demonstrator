import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Scope2Method } from '@sustainability/core';
import dataUrl from './demo-data.json?url';
import { parseAppData, type AppData } from './appData';
import { buildYearModel, type YearModel } from '../model/drill';
import { DATA_LABELS } from '../i18n/dataLabels';
import { useLanguage } from '../i18n/LanguageContext';
import { translate } from '../i18n/translate';
import type { TextKey } from '../i18n/de';

interface DataContextValue {
  data: AppData;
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

  const data = state.status === 'ready' ? state.data : null;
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
      const fromDb = data?.translations[language]?.[key];
      if (fromDb) return fromDb;
      const fromData = DATA_LABELS[language][key];
      if (fromData) return fromData;
      return translate(language, key as TextKey) ?? key;
    },
    [data, language],
  );

  const value = useMemo(() => (data ? { data, model, label } : null), [data, model, label]);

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
