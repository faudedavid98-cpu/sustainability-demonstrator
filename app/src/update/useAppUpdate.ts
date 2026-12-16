import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { Update } from '@tauri-apps/plugin-updater';
import { kioskConfig } from '../config';
import { errorText, inTauri, progressPercent, type UpdateState } from './updateState';

/**
 * Self-update (decision "Auto-Updates"): check quietly at start, install only when the
 * presenter presses the button. Release builds only; elsewhere the state stays "unavailable".
 */
export function useAppUpdate() {
  const [state, setState] = useState<UpdateState>({ kind: 'unavailable' });
  const [version, setVersion] = useState<string | null>(null);
  const [exePath, setExePath] = useState<string | null>(null);
  const update = useRef<Update | null>(null);

  const check = useCallback(async () => {
    if (!inTauri()) return;
    // Local builds have no updater: show only the version.
    const enabled = await invoke<boolean>('updater_enabled').catch(() => false);
    if (!enabled) {
      setState({ kind: 'unavailable' });
      return;
    }
    setState({ kind: 'checking' });
    try {
      const { check: checkForUpdate } = await import('@tauri-apps/plugin-updater');
      const found = await checkForUpdate({ timeout: kioskConfig.updateCheckTimeoutMs });
      update.current = found;
      setState(found ? { kind: 'available', version: found.version } : { kind: 'current', checkedAt: new Date() });
    } catch (err) {
      // Shown in the presenter bar, so the cause is visible on the kiosk.
      setState({ kind: 'error', message: errorText(err) });
    }
  }, []);

  const install = useCallback(async () => {
    const found = update.current;
    if (!found) return;
    let total: number | undefined;
    let downloaded = 0;
    setState({ kind: 'installing', version: found.version, percent: null });
    try {
      await found.downloadAndInstall((event) => {
        if (event.event === 'Started') total = event.data.contentLength;
        if (event.event === 'Progress') {
          downloaded += event.data.chunkLength;
          setState({ kind: 'installing', version: found.version, percent: progressPercent(downloaded, total) });
        }
      });
      // Windows closes the app for the installer; restart covers the other cases.
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      setState({ kind: 'error', message: errorText(err) });
    }
  }, []);

  useEffect(() => {
    if (!inTauri()) return;
    import('@tauri-apps/api/app')
      .then(({ getVersion }) => getVersion())
      .then(setVersion)
      .catch(() => setVersion(null));
    invoke<string>('exe_path')
      .then((path) => setExePath(path || null))
      .catch(() => setExePath(null));
    if (kioskConfig.updateCheckOnStart) void check();
  }, [check]);

  return { state, version, exePath, check, install };
}
