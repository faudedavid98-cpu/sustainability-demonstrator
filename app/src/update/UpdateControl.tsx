import { useLanguage } from '../i18n/LanguageContext';
import { clockTime } from './updateState';
import type { useAppUpdate } from './useAppUpdate';

type Props = ReturnType<typeof useAppUpdate>;

/** Version and update button in the presenter bar. Visitors never see it. */
export function UpdateControl({ state, version, check, install }: Props) {
  const { t } = useLanguage();
  if (state.kind === 'unavailable' && !version) return null;

  return (
    <div className="update-control">
      {version && <span className="switch-label">{t('update.version', { version })}</span>}
      {state.kind === 'available' && (
        <button type="button" className="btn btn-small active" onClick={() => void install()}>
          {t('update.install', { version: state.version })}
        </button>
      )}
      {state.kind === 'installing' && (
        <span className="switch-label" role="status">
          {state.percent === null ? t('update.installing') : t('update.progress', { percent: String(state.percent) })}
        </span>
      )}
      {state.kind === 'checking' && <span className="switch-label">{t('update.checking')}</span>}
      {(state.kind === 'current' || state.kind === 'error') && (
        <button type="button" className="btn btn-small" onClick={() => void check()}>
          {state.kind === 'error' ? t('update.failed') : t('update.check')}
        </button>
      )}
      {state.kind === 'current' && (
        <span className="update-error" role="status">
          {t('update.current', { time: clockTime(state.checkedAt) })}
        </span>
      )}
      {state.kind === 'error' && <span className="update-error">{state.message.slice(0, 160)}</span>}
    </div>
  );
}
