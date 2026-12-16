/** States of the self-updater, shown in the presenter bar. Pure logic, tested without Tauri. */
export type UpdateState =
  | { kind: 'unavailable' } // browser, dev build or local build without the updater
  | { kind: 'checking' }
  | { kind: 'current'; checkedAt: Date } // checked, nothing new
  | { kind: 'available'; version: string }
  | { kind: 'installing'; version: string; percent: number | null }
  | { kind: 'error'; message: string };

/** Download progress in percent, or null while the total size is unknown. */
export function progressPercent(downloaded: number, total: number | undefined): number | null {
  if (!total || total <= 0) return null;
  return Math.min(100, Math.round((downloaded / total) * 100));
}

/** True if the app runs inside Tauri (not in the browser preview). */
export function inTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Readable text of whatever the updater threw (string, Error or object). */
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/** Time of day as HH:MM for "checked at" hints. */
export function clockTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
