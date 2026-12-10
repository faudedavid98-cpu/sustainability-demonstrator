import { useEffect, useMemo, useRef, useState } from 'react';
import { yearTotals, type YearTotals } from '@sustainability/core';
import { useData } from '../data/DataContext';
import type { LibrarySet, StoredAdjustment } from '../data/appData';
import { useLanguage } from '../i18n/LanguageContext';
import type { TextKey } from '../i18n/de';
import { LOCALES, type Language } from '../i18n/translate';
import { chem, formatNumberPlain, formatPercent, formatQuantity, formatValueText } from '../model/format';
import { useView } from '../ui/ViewContext';
import { approvedForCore, toCore, type AdjustmentError, type LocalAdjustment } from './adjustments';
import { latestYear, recalcLatest } from './effectiveData';
import {
  buildRows,
  filterRows,
  LIBRARY_FILTERS,
  scope2MethodOf,
  storedAdjustmentsOf,
  suppliersOf,
  usageOf,
  versionsOf,
  type LibraryFilter,
  type LibraryRow,
} from './libraryModel';

/** Digits that fit a factor value: 9.114, 2.010, 0.201, 0.00042. */
function factorText(v: number | null, lang: Language): string {
  if (v === null) return '–';
  const abs = Math.abs(v);
  const digits = abs >= 100 ? 0 : abs >= 1 ? 2 : abs >= 0.01 ? 3 : 5;
  return formatNumberPlain(v, lang, digits);
}

function setLabel(set: LibrarySet | null, lang: Language): string {
  if (!set) return '';
  if (set.publisher === 'custom') return lang === 'de' ? 'Herleitung ISO 817' : 'Derived, ISO 817';
  return `${set.publisher} ${set.version}`;
}

const dateText = (iso: string | null, lang: Language) => (iso ? new Date(iso).toLocaleDateString(LOCALES[lang]) : '');

/**
 * Factor library screen (AP17): every factor with source, versions and use;
 * in presenter mode also adjustments with reason, four-eyes approval and log.
 */
export function LibraryView({ initialCode }: { initialCode: string | null }) {
  const { t, language } = useLanguage();
  const { data, label, adjustments, adjust } = useData();
  const { method, mode } = useView();
  const presenter = mode === 'presenter';
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(initialCode);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => setSelected(initialCode), [initialCode]);

  const rows = useMemo(() => buildRows(data, adjustments.adjustments, method), [data, adjustments, method]);
  const shown = filterRows(rows, filter, query, label);
  const row = rows.find((r) => r.code === selected) ?? null;
  const localCount = adjustments.adjustments.length;
  // codes whose short label is not unique (e.g. diesel upstream, stationary and mobile) show their description
  const labelCount = new Map<string, number>();
  for (const r of rows) labelCount.set(label(`factor.${r.code}`), (labelCount.get(label(`factor.${r.code}`)) ?? 0) + 1);
  const subtitle = (r: LibraryRow) => {
    if ((labelCount.get(label(`factor.${r.code}`)) ?? 0) > 1) return language === 'de' && r.info.descriptionDe ? r.info.descriptionDe : r.code;
    return r.funding ? t('lib.badge.funding') : r.info.categoryCode ? label(`ghg.${r.info.categoryCode}`) : '';
  };

  return (
    <section className="library-view">
      <div className="library-list">
        <div className="library-head">
          <h2 className="drill-title">{t('lib.title')}</h2>
          <span className="muted">
            {t('lib.count', { n: rows.length, sets: data.library.sets.length })}
          </span>
        </div>
        <input
          className="text-input"
          type="search"
          value={query}
          placeholder={t('lib.search')}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('lib.search')}
        />
        <div className="chips">
          {LIBRARY_FILTERS.map((f) => (
            <button key={f} type="button" className={filter === f ? 'btn btn-small active' : 'btn btn-small'} onClick={() => setFilter(f)}>
              {t(`lib.filter.${f}` as TextKey)}
            </button>
          ))}
        </div>
        <ul className="factor-list">
          {shown.map((r) => (
            <li key={r.code}>
              {factorRow(r, r.code === selected, () => setSelected(r.code))}
            </li>
          ))}
          {shown.length === 0 && <li className="muted">{t('lib.empty')}</li>}
        </ul>
        {presenter && (
          <div className="library-reset">
            {localCount > 0 && <span className="muted">{t('lib.local', { n: localCount })}</span>}
            {!confirmReset ? (
              <button type="button" className="btn btn-small" disabled={localCount === 0} onClick={() => setConfirmReset(true)}>
                {t('lib.reset')}
              </button>
            ) : (
              <div className="confirm-box">
                <p>{t('lib.reset.confirm')}</p>
                <div className="chips">
                  <button
                    type="button"
                    className="btn btn-small active"
                    onClick={() => {
                      adjust({ type: 'reset' });
                      setConfirmReset(false);
                    }}
                  >
                    {t('lib.reset.yes')}
                  </button>
                  <button type="button" className="btn btn-small" onClick={() => setConfirmReset(false)}>
                    {t('lib.adj.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="library-detail">
        {row ? <FactorDetail key={row.code} row={row} /> : <p className="muted library-pick">{t('lib.pick')}</p>}
      </div>
    </section>
  );

  function factorRow(r: LibraryRow, active: boolean, onPick: () => void) {
    return (
      <button type="button" className={`factor-row ${active ? 'is-active' : ''}`} onClick={onPick} data-scope={r.scope ?? undefined}>
        <span className="scope-dot" />
        <span className="factor-name">
          <strong>{label(`factor.${r.code}`)}</strong>
          <span className="muted small">
            {subtitle(r)}
            {r.shownSet ? ` · ${setLabel(r.shownSet, language)}` : ''}
          </span>
        </span>
        <span className="factor-badges">
          {r.shownAdjusted && <span className="badge ok">{t('lib.badge.adjusted')}</span>}
          {r.drafts > 0 && <span className="badge miss">{t('lib.badge.draft')}</span>}
          {r.shownSet?.region === 'GB' && <span className="badge uk">{t('lib.badge.uk')}</span>}
        </span>
        <span className="factor-value">
          <strong>{factorText(r.shownCo2ePerUnit, language)}</strong>
          <span className="muted small">{t('lib.perUnit', { unit: r.info.unit })}</span>
        </span>
      </button>
    );
  }
}

function FactorDetail({ row }: { row: LibraryRow }) {
  const { t, language } = useLanguage();
  const { data, baseData, label, adjustments } = useData();
  const { method, mode } = useView();
  const presenter = mode === 'presenter';
  const year = latestYear(data);
  const versions = versionsOf(data, row.code);
  const usage = usageOf(data, row.code, method);
  const stored = storedAdjustmentsOf(data, row.code);
  const local = adjustments.adjustments.filter((a) => a.factorCode === row.code).slice().reverse();
  const log = adjustments.log.filter((l) => l.factorCode === row.code).slice().reverse();
  const usedKeys = new Set(row.used.map((f) => `${f.provenance.factorSetId}|${f.provenance.region}|${f.provenance.validYear}`));
  const gwpSet = data.yearData[data.yearData.length - 1]!.input.config.gwpSet;
  const published = versions.find((v) => usedKeys.has(`${v.version.factorSetId}|${v.version.region}|${v.version.validYear}`)) ?? versions[0];

  return (
    <div className="factor-detail">
      <span className="eyebrow">
        {row.funding ? t('lib.badge.funding') : row.info.categoryCode ? label(`ghg.${row.info.categoryCode}`) : ''}
      </span>
      <h2 className="drill-title">{label(`factor.${row.code}`)}</h2>
      {language === 'de' && row.info.descriptionDe && <p className="muted">{row.info.descriptionDe}</p>}

      <div className="factor-current">
        {row.used.length > 0 ? (
          row.used.map((f) => (
            <div key={f.key} className="factor-current-item">
              <span className="eyebrow">
                {t('lib.current', { year })}
                {f.provenance.adjustment && f.provenance.note?.startsWith('supplier:')
                  ? ` · ${t('lib.forSupplier', { supplier: label(f.provenance.note.slice(9)) })}`
                  : row.used.length > 1 && row.used.some((u) => u.provenance.note?.startsWith('supplier:'))
                    ? ` · ${t('lib.otherSuppliers')}`
                    : ''}
                {f.scope2Method ? ` · ${t(`method.${f.scope2Method}`)}` : ''}
              </span>
              <span className="factor-big">
                {factorText(f.co2ePerUnit, language)} <small>{t('lib.perUnit', { unit: f.perUnitCode })}</small>
              </span>
              <span className="muted small">
                {f.provenance.kind === 'adjusted' && f.provenance.adjustment
                  ? `${t('calc.adjusted')} · ${t('lib.original', { value: factorText(f.provenance.adjustment.originalCo2ePerUnit, language) })}`
                  : f.provenance.kind === 'fallback'
                    ? t('calc.fallback')
                    : `${f.provenance.publisher ?? ''} ${f.provenance.version ?? ''} · ${f.provenance.validYear ?? ''} · ${f.provenance.region ?? ''}`}
              </span>
            </div>
          ))
        ) : (
          <div className="factor-current-item">
            <span className="eyebrow">{t('lib.unused')}</span>
            <span className="factor-big">
              {factorText(row.shownCo2ePerUnit, language)} <small>{t('lib.perUnit', { unit: row.info.unit })}</small>
            </span>
          </div>
        )}
      </div>

      {row.funding && <p className="note-box">{t('lib.fundingNote')}</p>}
      {versions.some((v) => v.version.region === 'GB') && !row.funding && <p className="note-box">{t('lib.ukNote')}</p>}

      {!row.funding && (
        <section className="drill-section">
          <h3 className="eyebrow">{t('lib.usage', { year })}</h3>
          {usage.length === 0 ? (
            <p className="muted">{t('lib.usage.none', { year })}</p>
          ) : (
            <table className="info-table">
              <tbody>
                {usage.map((u) => {
                  const src = data.yearData[data.yearData.length - 1]!.input.sources.find((s) => s.id === u.sourceId);
                  return (
                    <tr key={u.sourceId}>
                      <td>{src ? label(src.nameKey) : u.sourceId}</td>
                      <td className="num muted">{formatQuantity(u.quantityInFactorUnit, row.info.unit, language)}</td>
                      <td className="num">{formatValueText(u.co2eKg, 'co2e', language)}</td>
                    </tr>
                  );
                })}
                {usage.length > 1 && (
                  <tr className="sum-row">
                    <td>{t('lib.usage.total')}</td>
                    <td />
                    <td className="num">
                      {formatValueText(
                        usage.reduce((s, u) => s + u.co2eKg, 0),
                        'co2e',
                        language,
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </section>
      )}

      <section className="drill-section">
        <h3 className="eyebrow">{t('lib.versions')}</h3>
        <table className="info-table version-table">
          <thead>
            <tr>
              <th>{t('lib.version.source')}</th>
              <th>{t('lib.version.year')}</th>
              <th>{t('lib.version.region')}</th>
              <th className="num">{t('lib.version.value')}</th>
            </tr>
          </thead>
          <tbody>
            {versions.map(({ version: v, set }) => {
              const used = usedKeys.has(`${v.factorSetId}|${v.region}|${v.validYear}`);
              return (
                <tr key={`${v.factorSetId}|${v.region}|${v.validYear}|${v.boundary}|${v.scope2Method}`} className={used ? 'is-used' : ''}>
                  <td>
                    <strong>{setLabel(set, language)}</strong>
                    {used && <span className="badge ok">{t('lib.badge.used', { year })}</span>}
                    {set?.purpose === 'funding' && <span className="badge miss">{t('lib.badge.funding')}</span>}
                    {v.gwpBasisDiffers && <span className="badge">{t('lib.badge.ar5')}</span>}
                    {presenter && (
                      <div className="muted small gas-lines">
                        {chem(v.gases
                          .map((g) =>
                            g.gwp === null || g.gas === 'CO2e'
                              ? `${g.gas} ${factorText(g.valuePerUnit, language)}`
                              : `${g.gas} ${factorText(g.valuePerUnit, language)} × ${formatNumberPlain(g.gwp, language, 1)}`,
                          )
                          .join(' + '))}
                      </div>
                    )}
                    {presenter && v.sourceRef && <div className="muted small">{v.sourceRef}</div>}
                  </td>
                  <td>{v.validYear}</td>
                  <td>{v.region === 'GB' ? <span className="badge uk">GB</span> : v.region}</td>
                  <td className="num">
                    <strong>{factorText(v.co2ePerUnit, language)}</strong> <span className="muted">kg/{v.perUnitCode}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {presenter && <p className="muted small">{t('lib.gases', { set: gwpSet })}</p>}
      </section>

      <section className="drill-section">
        <h3 className="eyebrow">{t('lib.adjustments')}</h3>
        {stored.length + local.length === 0 && <p className="muted">{t('lib.adjustments.none')}</p>}
        {local.map((a) => (
          <div key={a.id}>{localCard(a, published?.version.co2ePerUnit ?? null)}</div>
        ))}
        {stored.map((a) => (
          <div key={a.id}>{storedCard(a)}</div>
        ))}
        {presenter && !row.funding ? (
          <NewAdjustment row={row} publishedValue={published?.version.co2ePerUnit ?? null} />
        ) : (
          !row.funding && <p className="muted small">{t('lib.presenterOnly')}</p>
        )}
      </section>

      {log.length > 0 && (
        <section className="drill-section">
          <h3 className="eyebrow">{t('lib.log')}</h3>
          <ul className="log-list">
            {log.map((l, i) => (
              <li key={i}>
                <span className="muted">{new Date(l.at).toLocaleString(LOCALES[language], { dateStyle: 'short', timeStyle: 'short' })}</span>{' '}
                {t(`lib.log.${l.action}` as TextKey, { by: l.by, text: l.text ?? '' })}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  function storedCard(a: StoredAdjustment) {
    return (
      <div className={`adj-card status-${a.status}`}>
        <div className="adj-head">
          <strong>{t('lib.adj.value', { value: `${factorText(a.value, language)} kg CO₂e`, unit: a.perUnitCode })}</strong>
          <span className={`badge ${a.status === 'approved' ? 'ok' : ''}`}>{t(`lib.adj.status.${a.status}` as TextKey)}</span>
        </div>
        <div>{a.reason}</div>
        <div className="muted small">
          {t('lib.adj.scope', { year: a.validFromYear, who: a.supplierRef ? label(a.supplierRef) : t('lib.allSuppliers') })}
          {a.evidence ? ` · ${t('lib.adj.evidence', { text: a.evidence })}` : ''}
        </div>
        <div className="muted small">
          {t('lib.adj.created', { by: a.createdBy, date: dateText(a.createdAt, language) })}
          {a.approvedBy ? ` · ${t('lib.adj.approved', { by: a.approvedBy, date: dateText(a.approvedAt, language) })}` : ''}
        </div>
        <div className="muted small">{t('lib.adj.fromDb')}</div>
      </div>
    );
  }

  function localCard(a: LocalAdjustment, publishedValue: number | null) {
    return (
      <div className={`adj-card status-${a.status}`}>
        <div className="adj-head">
          <strong>{t('lib.adj.value', { value: `${factorText(a.value, language)} kg CO₂e`, unit: a.perUnitCode })}</strong>
          {publishedValue !== null && publishedValue > 0 && (
            <span className="muted small">{formatPercent(a.value / publishedValue - 1, language, 0)}</span>
          )}
          <span className={`badge ${a.status === 'approved' ? 'ok' : a.status === 'draft' ? 'miss' : ''}`}>
            {t(`lib.adj.status.${a.status}` as TextKey)}
          </span>
        </div>
        <div>{a.reason}</div>
        <div className="muted small">
          {t('lib.adj.scope', { year: a.validFromYear, who: a.supplierRef ? label(a.supplierRef) : t('lib.allSuppliers') })}
          {a.evidence ? ` · ${t('lib.adj.evidence', { text: a.evidence })}` : ''}
        </div>
        <div className="muted small">
          {t('lib.adj.created', { by: a.createdBy, date: dateText(a.createdAt, language) })}
          {a.approvedBy ? ` · ${t('lib.adj.approved', { by: a.approvedBy, date: dateText(a.approvedAt, language) })}` : ''}
        </div>
        {a.status === 'withdrawn' && (
          <div className="muted small">
            {t('lib.adj.withdrawn', { by: a.withdrawnBy ?? '', date: dateText(a.withdrawnAt, language), reason: a.withdrawnReason ?? '' })}
          </div>
        )}
        {a.status === 'draft' && effect(a)}
        {presenter && a.status !== 'withdrawn' && <AdjustmentActions a={a} />}
      </div>
    );
  }

  /** What approving this draft would change in the latest year, calculated by the core. */
  function effect(a: LocalAdjustment) {
    const now = yearTotals(data.yearData[data.yearData.length - 1]!.output);
    const after = yearTotals(recalcLatest(baseData, [...approvedForCore(adjustments), toCore({ ...a, approvedBy: 'preview', approvedAt: new Date().toISOString() })]).output);
    return <EffectLines now={now} after={after} year={year} />;
  }
}

function EffectLines({ now, after, year }: { now: YearTotals; after: YearTotals; year: number }) {
  const { t, language } = useLanguage();
  const { method } = useView();
  const s2 = (x: YearTotals) => (method === 'market' ? x.scope2Market : x.scope2Location);
  const lines: [string, number, number][] = [
    ['Scope 1', now.scope1, after.scope1],
    ['Scope 2', s2(now), s2(after)],
    ['Scope 3', now.scope3, after.scope3],
  ];
  const changed = lines.filter(([, a, b]) => Math.abs(b - a) > 0.5);
  return (
    <div className="effect">
      <span className="eyebrow">{t('lib.adj.effect', { year })}</span>
      {changed.length === 0 ? (
        <span className="muted">±0 t</span>
      ) : (
        changed.map(([name, a, b]) => (
          <span key={name} className="effect-line">
            {name}: <strong>{`${b - a > 0 ? '+' : ''}${formatValueText(b - a, 'co2e', language)}`}</strong>
            <span className="muted"> ({a !== 0 ? formatPercent((b - a) / a, language, 1) : '–'})</span>
          </span>
        ))
      )}
    </div>
  );
}

function ErrorText({ error }: { error: AdjustmentError | null }) {
  const { t } = useLanguage();
  if (!error) return null;
  return <p className="form-error">{t(`lib.err.${error}` as TextKey)}</p>;
}

function AdjustmentActions({ a }: { a: LocalAdjustment }) {
  const { t } = useLanguage();
  const { adjust } = useData();
  const [open, setOpen] = useState<'approve' | 'withdraw' | null>(null);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<AdjustmentError | null>(null);
  const at = () => new Date().toISOString();

  if (!open)
    return (
      <div className="chips">
        {a.status === 'draft' && (
          <button type="button" className="btn btn-small active" onClick={() => setOpen('approve')}>
            {t('lib.adj.approve')}
          </button>
        )}
        <button type="button" className="btn btn-small" onClick={() => setOpen('withdraw')}>
          {a.status === 'draft' ? t('lib.adj.discard') : t('lib.adj.withdraw')}
        </button>
      </div>
    );

  const submit = () => {
    const e =
      open === 'approve'
        ? adjust({ type: 'approve', id: a.id, by: name, at: at() })
        : adjust({ type: 'withdraw', id: a.id, by: name, reason, at: at() });
    setError(e);
    if (!e) setOpen(null);
  };
  return (
    <div className="adj-form">
      <label className="field">
        <span>{open === 'approve' ? t('lib.adj.approver') : t('lib.adj.yourName')}</span>
        <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {open === 'withdraw' && (
        <label className="field">
          <span>{t('lib.adj.withdrawReason')}</span>
          <input className="text-input" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <ErrorText error={error} />
      <div className="chips">
        <button type="button" className="btn btn-small active" onClick={submit}>
          {open === 'approve' ? t('lib.adj.approve') : t('lib.adj.confirm')}
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            setOpen(null);
            setError(null);
          }}
        >
          {t('lib.adj.cancel')}
        </button>
      </div>
    </div>
  );
}

function NewAdjustment({ row, publishedValue }: { row: LibraryRow; publishedValue: number | null }) {
  const { t, language } = useLanguage();
  const { data, label, adjust } = useData();
  const year = latestYear(data);
  const suppliers = suppliersOf(data, row.code);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [supplier, setSupplier] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [by, setBy] = useState('');
  const [error, setError] = useState<AdjustmentError | null>(null);
  const valueRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) valueRef.current?.focus();
  }, [open]);

  if (!open)
    return (
      <button type="button" className="btn btn-small" onClick={() => setOpen(true)}>
        + {t('lib.new')}
      </button>
    );

  const num = value.trim() === '' ? Number.NaN : Number(value.replace(/\s/g, '').replace(',', '.'));
  const submit = () => {
    const e = adjust({
      type: 'create',
      by,
      at: new Date().toISOString(),
      draft: {
        factorCode: row.code,
        boundary: row.info.boundary as LocalAdjustment['boundary'],
        scope2Method: scope2MethodOf(data, row.code),
        supplierRef: supplier,
        validFromYear: year,
        value: num,
        perUnitCode: row.info.unit,
        reason,
        evidence,
      },
    });
    setError(e);
    if (!e) {
      setOpen(false);
      setValue('');
      setReason('');
      setEvidence('');
    }
  };

  return (
    <div className="adj-form adj-new">
      <h4>{t('lib.new')}</h4>
      <p className="muted small">{t('lib.new.hint')}</p>
      <label className="field">
        <span>{t('lib.new.value', { unit: row.info.unit })}</span>
        <input ref={valueRef} className="text-input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        {Number.isFinite(num) && publishedValue !== null && publishedValue > 0 && (
          <span className="muted small">
            {t('lib.new.change', { pct: formatPercent(num / publishedValue - 1, language, 0), value: factorText(publishedValue, language) })}
          </span>
        )}
      </label>
      {suppliers.length > 0 && (
        <div className="field">
          <span>{t('lib.new.for')}</span>
          <div className="chips">
            <button type="button" className={supplier === null ? 'btn btn-small active' : 'btn btn-small'} onClick={() => setSupplier(null)}>
              {t('lib.allSuppliers')}
            </button>
            {suppliers.map((s) => (
              <button key={s} type="button" className={supplier === s ? 'btn btn-small active' : 'btn btn-small'} onClick={() => setSupplier(s)}>
                {label(s)}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="field">
        <span>{t('lib.new.reason')}</span>
        <input className="text-input" value={reason} placeholder={t('lib.new.reasonPh')} onChange={(e) => setReason(e.target.value)} />
      </label>
      <label className="field">
        <span>{t('lib.new.evidence')}</span>
        <input className="text-input" value={evidence} placeholder={t('lib.new.evidencePh')} onChange={(e) => setEvidence(e.target.value)} />
      </label>
      <label className="field">
        <span>{t('lib.new.by')}</span>
        <input className="text-input" value={by} onChange={(e) => setBy(e.target.value)} />
      </label>
      <p className="muted small">{t('lib.new.validFrom', { year })}</p>
      <ErrorText error={error} />
      <div className="chips">
        <button type="button" className="btn btn-small active" onClick={submit}>
          {t('lib.new.save')}
        </button>
        <button type="button" className="btn btn-small" onClick={() => setOpen(false)}>
          {t('lib.adj.cancel')}
        </button>
      </div>
    </div>
  );
}
