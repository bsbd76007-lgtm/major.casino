'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';

import {
  clampDecimal,
  compareDecimal,
  divideDecimal,
  formatDecimalString,
  isDecimalString,
  multiplyDecimal,
  normalizeDecimal,
  STAKE_DECIMALS,
  sanitizeDecimalInput,
} from '@/lib/decimal';
import { useRegisterReplay } from '@/components/games/RoundSession';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { openPanel } from '@/lib/appPanels';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

export const DEFAULT_MIN_BET = '0.10';
export const DEFAULT_MAX_BET = '10000.00';

export interface BetControlsProps {
  amount: string;
  onAmountChange: (next: string) => void;
  balance?: string | null;
  minBet?: string;
  maxBet?: string;
  currency?: string;
  onBet: () => void;
  onCashout?: () => void;
  canCashout?: boolean;
  cashoutTone?: 'gold' | 'accent';
  cashoutAmount?: string | null;
  cashoutMultiplier?: number | null;
  disabled?: boolean;
  busy?: boolean;
  betLabel?: string;
  locale?: string;
  className?: string;
}

interface Validation {
  valid: boolean;
  message: string | null;
  needsFunds?: boolean;
}

const STYLE_ID = 'mj-bet-controls-styles';
const CSS = `
.mj-bet { display: flex; flex-direction: column; gap: 10px; width: 100%;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--mj-text); }
.mj-bet__label { font-size: 12px; font-weight: 600; color: var(--mj-muted); }
.mj-bet__row { display: flex; gap: 8px; align-items: stretch; }
.mj-bet__field { position: relative; flex: 1 1 auto; min-width: 0; }
.mj-bet__input { width: 100%; box-sizing: border-box; padding: 8px 56px 8px 10px;
  font-family: var(--mj-num); font-size: 15px; font-variant-numeric: tabular-nums;
  letter-spacing: -.01em; color: var(--mj-text); background: var(--mj-sunken);
  border: 1px solid var(--mj-hairline); border-radius: var(--mj-r); outline: none;
  box-shadow: var(--mj-input-inset);
  transition: border-color var(--mj-t), box-shadow var(--mj-t); }
.mj-bet__input::placeholder { color: var(--mj-placeholder); }
.mj-bet__input:focus-visible { border-color: transparent;
  box-shadow: var(--mj-input-inset), 0 0 0 2px rgba(59, 124, 255,.5); }
.mj-bet__input[aria-invalid="true"] { border-color: var(--mj-red); }
.mj-bet__input:disabled { opacity: .55; cursor: not-allowed; }
.mj-bet__currency { position: absolute; top: 50%; right: 12px; transform: translateY(-50%);
  font-size: 12px; font-weight: 600; color: var(--mj-muted); pointer-events: none; }
.mj-bet__mods { display: flex; gap: 6px; flex: 0 0 auto; }
.mj-bet__mod { min-width: 46px; padding: 0 10px; font-size: 13px; font-weight: 600;
  color: var(--mj-text); background: var(--mj-panel-2); border: 1px solid var(--mj-line); border-radius: var(--mj-r);
  cursor: pointer; transition: background var(--mj-t), color var(--mj-t), border-color var(--mj-t); }
.mj-bet__mod:hover:not(:disabled) { background: var(--mj-hover-2); color: #fff; }
.mj-bet__mod:active:not(:disabled) { transform: scale(.98) translateY(1px); }
.mj-bet__mod:focus-visible { outline: none; border-color: var(--mj-accent); box-shadow: var(--mj-ring); }
.mj-bet__mod:disabled { opacity: .45; cursor: not-allowed; }
.mj-bet__meta { display: flex; justify-content: space-between; gap: 12px;
  font-size: 12px; color: var(--mj-muted); font-variant-numeric: tabular-nums; }
.mj-bet__error { display: flex; align-items: center; justify-content: space-between;
  gap: 10px; margin: 0; font-size: 12px; font-weight: 500; color: var(--mj-red); }
.mj-bet__deposit { flex: 0 0 auto; padding: 4px 8px; font-family: inherit; font-size: 11px;
  font-weight: 800; letter-spacing: .04em; color: var(--mj-bg); background: var(--mj-accent);
  border: 0; border-radius: var(--mj-r); cursor: pointer; }
.mj-bet__deposit:hover { filter: brightness(1.08); box-shadow: var(--mj-cta-glow); }
.mj-bet__deposit:active { transform: scale(.98) translateY(1px); }
.mj-bet__deposit:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.mj-bet__action { width: 100%; padding: 8px 10px; font-size: 15px; font-weight: 700;
  letter-spacing: .02em; color: var(--mj-bg); background: var(--mj-accent); border: none;
  border-radius: var(--mj-r); cursor: pointer;
  transition: filter var(--mj-snap), transform var(--mj-snap), box-shadow var(--mj-snap); }
.mj-bet__action:hover:not(:disabled) { filter: brightness(1.08); box-shadow: var(--mj-cta-glow); }
.mj-bet__action:active:not(:disabled) { transform: scale(.98) translateY(1px); }
.mj-bet__action:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.mj-bet__action:disabled { opacity: .5; cursor: not-allowed; }
.mj-bet__action--cashout { color: #1a1204; background: #d9a441; }
.mj-bet__action--cashout:focus-visible { box-shadow: 0 0 0 3px rgba(217, 164, 65,.35); }
.mj-bet__action--cashout-accent { color: var(--mj-bg); background: var(--mj-accent); }
.mj-bet__action--cashout-accent:focus-visible { box-shadow: var(--mj-ring); }
.mj-bet__quote { display: block; margin-top: 2px; font-size: 12px; font-weight: 600; opacity: .8; }
@media (prefers-reduced-motion: reduce) {
  .mj-bet__input, .mj-bet__mod, .mj-bet__action { transition: none; }
}
`;

export function BetControls({
  amount,
  onAmountChange,
  balance = null,
  minBet = DEFAULT_MIN_BET,
  maxBet = DEFAULT_MAX_BET,
  currency = 'USD',
  onBet,
  onCashout,
  canCashout = false,
  cashoutTone = 'gold',
  cashoutAmount = null,
  cashoutMultiplier = null,
  disabled = false,
  busy = false,
  betLabel = 'Bet',
  locale,
  className,
}: BetControlsProps) {
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);

  const inputId = useId();
  const errorId = `${inputId}-error`;

  const ceiling = useMemo(() => {
    if (balance && isDecimalString(balance) && compareDecimal(balance, maxBet) < 0) {
      return normalizeDecimal(balance)!;
    }
    return normalizeDecimal(maxBet)!;
  }, [balance, maxBet]);

  const validation = useMemo<Validation>(() => {
    if (amount.trim() === '') return { valid: false, message: null };
    if (!isDecimalString(amount)) {
      return { valid: false, message: t('bet.invalidAmount') };
    }
    if (compareDecimal(amount, minBet) < 0) {
      return {
        valid: false,
        message: t('bet.minBet', {
          amount: formatDecimalString(minBet, 2, locale),
        }),
      };
    }
    if (compareDecimal(amount, maxBet) > 0) {
      return {
        valid: false,
        message: t('bet.maxBet', {
          amount: formatDecimalString(maxBet, 2, locale),
        }),
      };
    }
    if (balance && isDecimalString(balance) && compareDecimal(amount, balance) > 0) {
      return { valid: false, message: t('bet.insufficient'), needsFunds: true };
    }
    return { valid: true, message: null };
  }, [amount, minBet, maxBet, balance, locale, t]);

  const applyModifier = useCallback(
    (transform: (current: string) => string) => {
      const base = isDecimalString(amount) ? amount : minBet;
      sfx('click');
      onAmountChange(clampDecimal(transform(base), minBet, ceiling));
    },
    [amount, minBet, ceiling, onAmountChange]
  );

  const handleInput = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onAmountChange(sanitizeDecimalInput(event.target.value, STAKE_DECIMALS));
    },
    [onAmountChange]
  );

  const modifiersDisabled = disabled || busy || canCashout;
  const betDisabled = disabled || busy || !validation.valid;
  const showCashout = canCashout && typeof onCashout === 'function';

  // `busy` also covers a bet or a tile reveal in flight, so "cashing out" is
  // shown only while the cashout this button sent is the thing pending.
  const [cashoutSent, setCashoutSent] = useState(false);
  useEffect(() => {
    if (!busy) setCashoutSent(false);
  }, [busy]);

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (showCashout) {
        if (!disabled && !busy) {
          setCashoutSent(true);
          sfx('cashout');
          onCashout!();
        }
        return;
      }
      if (!betDisabled) {
        sfx('bet');
        onBet();
      }
    },
    [showCashout, disabled, busy, onCashout, betDisabled, onBet]
  );

  // The result card offers "play again" at the same stake; it runs exactly
  // what this button would, with the same validation.
  useRegisterReplay(
    showCashout || !isDecimalString(amount)
      ? null
      : {
          run: () => {
            if (betDisabled) return;
            sfx('bet');
            onBet();
          },
          amount,
          currency,
          disabled: betDisabled,
        }
  );

  return (
    <form
      className={className ? `mj-bet ${className}` : 'mj-bet'}
      onSubmit={handleSubmit}
      noValidate
    >
      <label className="mj-bet__label" htmlFor={inputId}>
        {t('bet.amount')}
      </label>

      <div className="mj-bet__row">
        <div className="mj-bet__field">
          <input
            id={inputId}
            className="mj-bet__input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            placeholder={formatDecimalString(minBet, 2, locale)}
            value={amount}
            onChange={handleInput}
            disabled={disabled || busy || canCashout}
            aria-invalid={validation.message !== null}
            aria-describedby={validation.message ? errorId : undefined}
          />
          <span className="mj-bet__currency">{currency}</span>
        </div>

        <div className="mj-bet__mods">
          <button
            type="button"
            className="mj-bet__mod"
            onClick={() => applyModifier((v) => divideDecimal(v, 2n))}
            disabled={modifiersDisabled}
            aria-label={t('bet.halve')}
          >
            ½
          </button>
          <button
            type="button"
            className="mj-bet__mod"
            onClick={() => applyModifier((v) => multiplyDecimal(v, 2n))}
            disabled={modifiersDisabled}
            aria-label={t('bet.double')}
          >
            2x
          </button>
          <button
            type="button"
            className="mj-bet__mod"
            onClick={() => applyModifier(() => ceiling)}
            disabled={modifiersDisabled}
            aria-label={t('bet.max')}
          >
            {t('bet.maxShort')}
          </button>
        </div>
      </div>

      <div className="mj-bet__meta">
        <span>
          {t('bet.min')} {formatDecimalString(minBet, 2, locale)} ·{' '}
          {t('bet.maxShort')} {formatDecimalString(maxBet, 2, locale)}
        </span>
        {balance !== null && isDecimalString(balance) && (
          <span>
            {t('bet.balance')} {formatDecimalString(balance, 2, locale)}
          </span>
        )}
      </div>

      {validation.message && (
        <p className="mj-bet__error" id={errorId} role="alert">
          {validation.message}
          {validation.needsFunds && (
            <button
              type="button"
              className="mj-bet__deposit"
              onClick={() => openPanel('deposit')}
            >
              {t('bet.deposit')}
            </button>
          )}
        </p>
      )}

      {showCashout ? (
        <button
          type="submit"
          className={`mj-bet__action mj-bet__action--cashout${
            cashoutTone === 'accent' ? ' mj-bet__action--cashout-accent' : ''
          }`}
          disabled={disabled || busy}
        >
          {busy && cashoutSent ? t('bet.cashingOut') : t('bet.cashout')}
          {cashoutAmount && isDecimalString(cashoutAmount) && (
            <span className="mj-bet__quote">
              {formatDecimalString(cashoutAmount, 2, locale)} {currency}
              {cashoutMultiplier ? ` · ${cashoutMultiplier.toFixed(2)}×` : ''}
            </span>
          )}
        </button>
      ) : (
        <button type="submit" className="mj-bet__action" disabled={betDisabled}>
          {busy ? t('bet.placing') : betLabel}
        </button>
      )}
    </form>
  );
}

export default BetControls;
