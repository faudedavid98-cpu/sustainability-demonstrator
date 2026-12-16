import { useLanguage } from '../i18n/LanguageContext';
import { UpdateControl } from './UpdateControl';
import type { useAppUpdate } from './useAppUpdate';

type Props = ReturnType<typeof useAppUpdate>;

/**
 * Version, program path and update status in the service corner (5 taps top left),
 * next to the maintenance exit. Shows which program runs: only the installed app updates itself.
 */
export function ServiceInfo(props: Props) {
  const { t } = useLanguage();
  const { exePath, state } = props;
  if (!props.version && !exePath) return null;
  const localBuild = exePath !== null && /[\\/]target[\\/]/i.test(exePath);

  return (
    <div className="service-info">
      <UpdateControl {...props} />
      {state.kind === 'unavailable' && <span className="update-error">{t('update.none')}</span>}
      {exePath && <span className="service-path">{exePath}</span>}
      {localBuild && <span className="service-warning">{t('update.localBuild')}</span>}
    </div>
  );
}
