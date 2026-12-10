import { describe, expect, it } from 'vitest';
import { approvedForCore, check, emptyState, loadState, reduce, saveState, STORAGE_KEY, type DraftInput } from './adjustments';

const draft: DraftInput = {
  factorCode: 'steel_purchased.cradle_to_gate',
  boundary: 'lifecycle',
  scope2Method: null,
  supplierRef: null,
  validFromYear: 2026,
  value: 900,
  perUnitCode: 't',
  reason: ' EPD  Lieferant ',
  evidence: '',
};
const at = '2026-12-10T15:00:00Z';

describe('kiosk factor adjustments', () => {
  const created = reduce(emptyState(), { type: 'create', draft, by: 'Anna', at });
  const a = created.adjustments[0]!;

  it('creates a draft with a cleaned reason and a log entry', () => {
    expect(a.status).toBe('draft');
    expect(a.reason).toBe('EPD Lieferant');
    expect(a.evidence).toBeNull();
    expect(created.log.map((l) => l.action)).toEqual(['created']);
    expect(approvedForCore(created)).toEqual([]);
  });

  it('refuses a draft without reason, name or valid value', () => {
    expect(check(emptyState(), { type: 'create', draft: { ...draft, reason: '  ' }, by: 'Anna', at })).toBe('reason_missing');
    expect(check(emptyState(), { type: 'create', draft, by: ' ', at })).toBe('name_missing');
    expect(check(emptyState(), { type: 'create', draft: { ...draft, value: -1 }, by: 'Anna', at })).toBe('value_invalid');
    expect(check(emptyState(), { type: 'create', draft: { ...draft, value: Number.NaN }, by: 'Anna', at })).toBe('value_invalid');
  });

  it('needs a second person for the approval (four eyes)', () => {
    expect(check(created, { type: 'approve', id: a.id, by: ' anna ', at })).toBe('same_person');
    expect(reduce(created, { type: 'approve', id: a.id, by: 'anna', at })).toBe(created);
    expect(check(created, { type: 'approve', id: a.id, by: 'Anna', at }, false)).toBeNull();
  });

  const approved = reduce(created, { type: 'approve', id: a.id, by: 'Ben', at });

  it('counts only approved adjustments in the calculation', () => {
    const core = approvedForCore(approved);
    expect(core).toHaveLength(1);
    expect(core[0]).toMatchObject({ value: 900, approvedBy: 'Ben', gas: 'CO2e', validToYear: null });
    expect(check(approved, { type: 'approve', id: a.id, by: 'Carla', at })).toBe('not_draft');
  });

  it('withdraws only with a reason and keeps the record', () => {
    expect(check(approved, { type: 'withdraw', id: a.id, by: 'Ben', reason: '', at })).toBe('withdraw_reason_missing');
    const w = reduce(approved, { type: 'withdraw', id: a.id, by: 'Ben', reason: 'EPD abgelaufen', at });
    expect(w.adjustments[0]).toMatchObject({ status: 'withdrawn', value: 900, withdrawnReason: 'EPD abgelaufen' });
    expect(approvedForCore(w)).toEqual([]);
    expect(w.log.map((l) => l.action)).toEqual(['created', 'approved', 'withdrawn']);
    expect(check(w, { type: 'withdraw', id: a.id, by: 'Ben', reason: 'x', at })).toBe('already_withdrawn');
  });

  it('resets to the demo state', () => {
    expect(reduce(approved, { type: 'reset' })).toEqual(emptyState());
  });

  it('survives a restart through the storage and ignores broken data', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    saveState(storage, approved);
    expect(loadState(storage)).toEqual(approved);
    saveState(storage, emptyState());
    expect(store.has(STORAGE_KEY)).toBe(false);
    store.set(STORAGE_KEY, '{kaputt');
    expect(loadState(storage)).toEqual(emptyState());
    expect(loadState(null)).toEqual(emptyState());
  });
});
