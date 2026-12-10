/**
 * Generic drilldown navigation: a stack of levels from the start screen down
 * to the detail. Content of the levels comes later (AP9); here only the mechanics.
 */
import type { TextKey } from '../i18n/de';

export interface NavLevel {
  /** Stable id, e.g. "scope-2" or "site-plant". */
  id: string;
  /** Text key for the breadcrumb label, so it follows the language switch. */
  labelKey: TextKey;
  /** Values for placeholders in the label text. */
  labelParams?: Record<string, string | number>;
}

export interface NavState {
  /** Levels below the start screen; empty means start screen. */
  stack: NavLevel[];
  /** Direction of the last change, used for the slide animation. */
  direction: 'forward' | 'back' | 'none';
}

export type NavAction =
  | { type: 'push'; level: NavLevel }
  | { type: 'back' }
  | { type: 'jump'; depth: number }
  | { type: 'home' };

export const initialNavState: NavState = { stack: [], direction: 'none' };

export function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case 'push':
      return { stack: [...state.stack, action.level], direction: 'forward' };
    case 'back':
      if (state.stack.length === 0) return state;
      return { stack: state.stack.slice(0, -1), direction: 'back' };
    case 'jump': {
      // depth 0 = start screen, depth n = keep the first n levels.
      const depth = Math.max(0, Math.min(action.depth, state.stack.length));
      if (depth === state.stack.length) return state;
      return { stack: state.stack.slice(0, depth), direction: 'back' };
    }
    case 'home':
      if (state.stack.length === 0) return state;
      return { stack: [], direction: 'back' };
  }
}
