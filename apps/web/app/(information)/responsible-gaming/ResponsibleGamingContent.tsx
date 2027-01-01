'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  useSaferPlay,
  type DepositLimit,
  type ExclusionLength,
  type LimitPeriod,
} from '@/hooks/useSaferPlay';
import { ApiError } from '@/lib/api';
import { formatDecimalString, sanitizeDecimalInput } from '@/lib/decimal';
import { HELPLINES } from '@/lib/helplines';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const LENGTHS: readonly ExclusionLength[] = ['24h', '7d', '30d', '6m', '1y', 'permanent'];
const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/;

const STYLE_ID = 'mj-safer-play';
const CSS = `
.safer__row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 12px 0;
  border-top: 1px solid var(--mj-line); }
.safer__row:first-of-type { border-top: 0; }
.safer__name { flex: 1 1 180px; font-size: 13.5px; font-weight: 700; color: var(--mj-text); }
.safer__name small { display: block; margin-top: 2px; font-size: 12px; font-weight: 500; line-height: 1.5; color: var(--mj-muted); }
.safer__input { width: 120px; padding: 8px 10px; font: inherit; font-size: 13.5px; color: var(--mj-text);
  background: var(--mj-sunken); border: 1px solid var(--mj-line-2); border-radius: var(--mj-r); }
.safer__input:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.safer__btn { padding: 8px 12px; font: inherit; font-size: 13px; font-weight: 700; color: var(--mj-text);
  background: var(--mj-hover); border: 1px solid var(--mj-line-2); border-radius: var(--mj-r); cursor: pointer; }
.safer__btn:hover:not(:disabled) { background: var(--mj-hover-2); }
.safer__btn:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.safer__btn:disabled { opacity: .5; cursor: not-allowed; }
.safer__btn[aria-pressed="true"] { border-color: var(--mj-accent); }
.safer__btn--stop { color: #ffffff; background: #b3444f; border-color: #b3444f; }
.safer__btn--stop:hover:not(:disabled) { background: #a03a45; }
.safer__choices { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.safer__confirm { padding: 12px; margin-top: 12px; border: 1px solid #b3444f; border-radius: var(--mj-r); }
.safer__error { font-weight: 700; }
.info__section p.safer__error { color: var(--mj-red); }
`;

function LimitRow({
  limit,
  onSave,
}: {
  limit: DepositLimit;
  onSave: (period: LimitPeriod, amount: string | null) => Promise<boolean>;
}) {
  const { t, locale } = useLanguage();
  const [value, setValue] = useState(limit.amount ?? '');
  const [busy, setBusy] = useState(false);
  const valid = AMOUNT.test(value) && Number(value) >= 1;
  const usd = (amount: string) => `$${formatDecimalString(amount, 2)}`;
  const inputId = `limit-${limit.period}`;

  const save = async (amount: string | null) => {
    setBusy(true);
    if (await onSave(limit.period, amount)) setValue(amount ?? '');
    setBusy(false);
  };

  return (
    <form
      className="safer__row"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (valid && !busy) void save(value);
      }}
    >
      <label className="safer__name" htmlFor={inputId}>
        {t(`saferPlay.period_${limit.period}`)}
        <small>
          {limit.amount && limit.remaining
            ? t('saferPlay.limitNow', { amount: usd(limit.amount), left: usd(limit.remaining) })
            : t('saferPlay.noLimit')}
          {limit.pending && (
            <>
              <br />
              {t(limit.pending.amount ? 'saferPlay.pendingRaise' : 'saferPlay.pendingRemoval', {
                amount: limit.pending.amount ? usd(limit.pending.amount) : '',
                date: new Date(limit.pending.at).toLocaleString(locale),
              })}
            </>
          )}
        </small>
      </label>
      <input
        id={inputId}
        className="safer__input"
        inputMode="decimal"
        autoComplete="off"
        placeholder="USD"
        value={value}
        onChange={(event) => setValue(sanitizeDecimalInput(event.target.value, 2))}
      />
      <button type="submit" className="safer__btn" disabled={!valid || busy}>
        {t('saferPlay.save')}
      </button>
      {limit.pending ? (
        <button type="button" className="safer__btn" disabled={busy} onClick={() => void save(limit.amount)}>
          {t('saferPlay.keepCurrent')}
        </button>
      ) : (
        limit.amount && (
          <button type="button" className="safer__btn" disabled={busy} onClick={() => void save(null)}>
            {t('saferPlay.remove')}
          </button>
        )
      )}
    </form>
  );
}

export function ResponsibleGamingContent() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t, locale } = useLanguage();
  const { signedIn, state, failed, reload, setLimit, exclude } = useSaferPlay();
  const [length, setLength] = useState<ExclusionLength | null>(null);
  const [busy, setBusy] = useState(false);
  const [limitError, setLimitError] = useState<string | null>(null);
  const [excludeError, setExcludeError] = useState<string | null>(null);

  const saveLimit = async (period: LimitPeriod, amount: string | null) => {
    setLimitError(null);
    try {
      await setLimit(period, amount);
      return true;
    } catch {
      setLimitError(t('saferPlay.saveError'));
      return false;
    }
  };

  const confirmExclusion = async () => {
    if (!length || busy) return;
    setBusy(true);
    setExcludeError(null);
    try {
      await exclude(length);
      setLength(null);
    } catch (err) {
      setExcludeError(
        t(err instanceof ApiError && err.message === 'cannot_shorten'
          ? 'saferPlay.cannotShorten'
          : 'saferPlay.saveError')
      );
    } finally {
      setBusy(false);
    }
  };

  const signIn = (
    <p>
      <Link href="/login?next=%2Fresponsible-gaming">{t('saferPlay.signIn')}</Link>
    </p>
  );
  const loadFailed = (
    <p role="alert">
      {t('saferPlay.loadError')}{' '}
      <button type="button" className="safer__btn" onClick={() => void reload()}>
        {t('saferPlay.retry')}
      </button>
    </p>
  );
  const exclusion = state?.exclusion ?? null;

  return (
    <>
      <h1 className="info__title">{t('saferPlay.title')}</h1>
      <p className="info__lede">{t('saferPlay.lede')}</p>

      <p className="info__note info__note--age">
        <b>{t('rules.ageBadge')}</b>
        <span>{t('rules.ageBadgeBody')}</span>
      </p>

      <section className="info__section" id="help">
        <h2>{t('saferPlay.helpTitle')}</h2>
        <p>{t('saferPlay.helpBody')}</p>
        <ul className="info__list">
          {HELPLINES.map((line) => (
            <li key={line.name}>
              <a href={line.href} target="_blank" rel="noopener noreferrer">
                {line.name}
              </a>
              {line.phone && (
                <>
                  {' · '}
                  <a href={`tel:${line.phone.replace(/[^\d]/g, '')}`}>{line.phone}</a>
                </>
              )}
              {' · '}
              {t(`saferPlay.${line.key}`)}
            </li>
          ))}
        </ul>
      </section>

      <section className="info__section" id="limits">
        <h2>{t('saferPlay.limitsTitle')}</h2>
        <p>{t('saferPlay.limitsBody')}</p>
        {!signedIn && signIn}
        {signedIn && failed && !state && loadFailed}
        {state?.limits.map((limit) => <LimitRow key={limit.period} limit={limit} onSave={saveLimit} />)}
        {limitError && <p className="safer__error" role="alert">{limitError}</p>}
      </section>

      <section className="info__section" id="exclude">
        <h2>{t('saferPlay.excludeTitle')}</h2>
        <p>{t('saferPlay.excludeBody')}</p>
        {!signedIn && signIn}
        {signedIn && failed && !state && loadFailed}
        {exclusion && (
          <p role="status">
            <b>
              {exclusion.until
                ? t('saferPlay.excludedUntil', { date: new Date(exclusion.until).toLocaleString(locale) })
                : t('saferPlay.excludedForever')}
            </b>
          </p>
        )}
        {state && !exclusion?.permanent && (
          <>
            {exclusion && <p>{t('saferPlay.extend')}</p>}
            <div className="safer__choices" role="group" aria-label={t('saferPlay.excludeTitle')}>
              {LENGTHS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="safer__btn"
                  aria-pressed={length === option}
                  onClick={() => {
                    setLength(option);
                    setExcludeError(null);
                  }}
                >
                  {t(`saferPlay.length_${option}`)}
                </button>
              ))}
            </div>
            {length && (
              <div className="safer__confirm">
                <p>
                  {length === 'permanent'
                    ? t('saferPlay.confirmForever')
                    : t('saferPlay.confirm', { length: t(`saferPlay.length_${length}`) })}
                </p>
                <div className="safer__choices">
                  <button type="button" className="safer__btn safer__btn--stop" disabled={busy} onClick={() => void confirmExclusion()}>
                    {t('saferPlay.confirmYes')}
                  </button>
                  <button type="button" className="safer__btn" disabled={busy} onClick={() => setLength(null)}>
                    {t('saferPlay.cancel')}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
        {excludeError && <p className="safer__error" role="alert">{excludeError}</p>}
      </section>

      <section className="info__section" id="signs">
        <h2>{t('saferPlay.signsTitle')}</h2>
        <ul className="info__list">
          {[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`saferPlay.sign${n}`)}</li>)}
        </ul>
        <p>{t('saferPlay.signsBody')}</p>
      </section>
    </>
  );
}
