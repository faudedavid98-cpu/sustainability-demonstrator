/**
 * Factor adjustments made on the kiosk (AP17, decisions 2026-12-10):
 * - stored permanently on the kiosk (browser storage of the WebView), with a log;
 *   presenter mode has a button that resets everything to the demo state,
 * - four-eyes approval: a draft only counts once a second person approves it,
 * - values never change: to change a value, withdraw the adjustment (with reason)
 *   and create a new one,
 * - an adjustment applies from the latest reporting year on; earlier years stay
 *   frozen at their approved runs.
 * Pure functions only; React state and storage live in DataContext.
 */
import type { Boundary, FactorAdjustment, Scope2Method } from '@sustainability/core';

/** Ids of kiosk adjustments start here so they never collide with database ids. */
export const LOCAL_ID_BASE = 1_000_000;
export const STORAGE_KEY = 'sustainability-demonstrator.factor-adjustments';
const STATE_VERSION = 1;

export type AdjustmentStatus = 'draft' | 'approved' | 'withdrawn';

export interface LocalAdjustment {
  id: number;
  factorCode: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  /** null = all suppliers */
  supplierRef: string | null;
  validFromYear: number;
  /** kg CO2e per unit */
  value: number;
  perUnitCode: string;
  reason: string;
  evidence: string | null;
  createdBy: string;
  createdAt: string;
  status: AdjustmentStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  withdrawnBy: string | null;
  withdrawnAt: string | null;
  withdrawnReason: string | null;
}

export interface LogEntry {
  at: string;
  adjustmentId: number;
  factorCode: string;
  action: 'created' | 'approved' | 'withdrawn';
  by: string;
  text: string | null;
}

export interface AdjustmentState {
  version: number;
  nextId: number;
  adjustments: LocalAdjustment[];
  log: LogEntry[];
}

export interface DraftInput {
  factorCode: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  supplierRef: string | null;
  validFromYear: number;
  value: number;
  perUnitCode: string;
  reason: string;
  evidence: string | null;
}

export type AdjustmentAction =
  | { type: 'create'; draft: DraftInput; by: string; at: string }
  | { type: 'approve'; id: number; by: string; at: string }
  | { type: 'withdraw'; id: number; by: string; reason: string; at: string }
  | { type: 'reset' };

export type AdjustmentError =
  | 'value_invalid'
  | 'reason_missing'
  | 'name_missing'
  | 'same_person'
  | 'not_found'
  | 'not_draft'
  | 'already_withdrawn'
  | 'withdraw_reason_missing';

export const emptyState = (): AdjustmentState => ({ version: STATE_VERSION, nextId: LOCAL_ID_BASE + 1, adjustments: [], log: [] });

const clean = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ');
/** Same person if the names match ignoring case and spaces. */
export const samePerson = (a: string, b: string) => clean(a).toLocaleLowerCase('de') === clean(b).toLocaleLowerCase('de');

/** Checks an action; null = allowed. */
export function check(state: AdjustmentState, action: AdjustmentAction, fourEyes = true): AdjustmentError | null {
  switch (action.type) {
    case 'reset':
      return null;
    case 'create': {
      const d = action.draft;
      if (!Number.isFinite(d.value) || d.value < 0) return 'value_invalid';
      if (!clean(d.reason)) return 'reason_missing';
      if (!clean(action.by)) return 'name_missing';
      return null;
    }
    case 'approve': {
      const a = state.adjustments.find((x) => x.id === action.id);
      if (!a) return 'not_found';
      if (a.status !== 'draft') return 'not_draft';
      if (!clean(action.by)) return 'name_missing';
      if (fourEyes && samePerson(a.createdBy, action.by)) return 'same_person';
      return null;
    }
    case 'withdraw': {
      const a = state.adjustments.find((x) => x.id === action.id);
      if (!a) return 'not_found';
      if (a.status === 'withdrawn') return 'already_withdrawn';
      if (!clean(action.by)) return 'name_missing';
      if (!clean(action.reason)) return 'withdraw_reason_missing';
      return null;
    }
  }
}

/** Applies an action. Invalid actions leave the state unchanged (call check first for the reason). */
export function reduce(state: AdjustmentState, action: AdjustmentAction, fourEyes = true): AdjustmentState {
  if (check(state, action, fourEyes) !== null) return state;
  switch (action.type) {
    case 'reset':
      return emptyState();
    case 'create': {
      const d = action.draft;
      const a: LocalAdjustment = {
        ...d,
        id: state.nextId,
        reason: clean(d.reason),
        evidence: clean(d.evidence) || null,
        createdBy: clean(action.by),
        createdAt: action.at,
        status: 'draft',
        approvedBy: null,
        approvedAt: null,
        withdrawnBy: null,
        withdrawnAt: null,
        withdrawnReason: null,
      };
      return {
        ...state,
        nextId: state.nextId + 1,
        adjustments: [...state.adjustments, a],
        log: [...state.log, { at: action.at, adjustmentId: a.id, factorCode: a.factorCode, action: 'created', by: a.createdBy, text: a.reason }],
      };
    }
    case 'approve': {
      const by = clean(action.by);
      const target = state.adjustments.find((x) => x.id === action.id)!;
      return {
        ...state,
        adjustments: state.adjustments.map((x) => (x.id === action.id ? { ...x, status: 'approved', approvedBy: by, approvedAt: action.at } : x)),
        log: [...state.log, { at: action.at, adjustmentId: action.id, factorCode: target.factorCode, action: 'approved', by, text: null }],
      };
    }
    case 'withdraw': {
      const by = clean(action.by);
      const reason = clean(action.reason);
      const target = state.adjustments.find((x) => x.id === action.id)!;
      return {
        ...state,
        adjustments: state.adjustments.map((x) =>
          x.id === action.id ? { ...x, status: 'withdrawn', withdrawnBy: by, withdrawnAt: action.at, withdrawnReason: reason } : x,
        ),
        log: [...state.log, { at: action.at, adjustmentId: action.id, factorCode: target.factorCode, action: 'withdrawn', by, text: reason }],
      };
    }
  }
}

/** Adjustment in the form the calculation core takes. */
export function toCore(a: LocalAdjustment | (DraftInput & { id: number; createdBy: string; createdAt: string; approvedBy?: string | null; approvedAt?: string | null })): FactorAdjustment {
  return {
    id: a.id,
    factorCode: a.factorCode,
    boundary: a.boundary,
    scope2Method: a.scope2Method,
    supplierRef: a.supplierRef,
    validFromYear: a.validFromYear,
    validToYear: null,
    gas: 'CO2e',
    gasDetail: null,
    value: a.value,
    perUnitCode: a.perUnitCode,
    gwpBasis: null,
    reason: a.reason,
    evidence: a.evidence,
    createdBy: a.createdBy,
    createdAt: a.createdAt,
    approvedBy: a.approvedBy ?? a.createdBy,
    approvedAt: a.approvedAt ?? a.createdAt,
  };
}

/** Approved kiosk adjustments, for the calculation. */
export function approvedForCore(state: AdjustmentState): FactorAdjustment[] {
  return state.adjustments.filter((a) => a.status === 'approved').map(toCore);
}

export function loadState(storage: Pick<Storage, 'getItem'> | null): AdjustmentState {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const s = JSON.parse(raw) as AdjustmentState;
    if (s.version !== STATE_VERSION || !Array.isArray(s.adjustments) || !Array.isArray(s.log)) return emptyState();
    return s;
  } catch {
    return emptyState();
  }
}

export function saveState(storage: Pick<Storage, 'setItem' | 'removeItem'> | null, state: AdjustmentState): void {
  try {
    if (state.adjustments.length === 0 && state.log.length === 0) storage?.removeItem(STORAGE_KEY);
    else storage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage full or blocked: the kiosk keeps working with the state in memory
  }
}
