'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { useLanguage } from '@/components/providers/LanguageProvider';
import { formatDecimalString, fromUnits, isDecimalString, toUnits } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

// What one game page has won or lost since the player opened it. It is a
// display tally of rounds the server already settled — the stake each round
// cost and what it paid back — kept in exact units, never a float. It is not
// a balance and moves no money; leaving the page starts a fresh session.

export interface ReplayAction {
  run: () => void;
  // The stake the repeat will place, for the button's label.
  amount: string;
  currency?: string;
  disabled: boolean;
}

interface RoundSessionValue {
  net: bigint;
  rounds: number;
  record: (stake: string | null | undefined, payout: string | null | undefined) => void;
  replay: ReplayAction | null;
  setReplay: (action: ReplayAction | null) => void;
}

const RoundSessionContext = createContext<RoundSessionValue | null>(null);

export function useRoundSession(): RoundSessionValue | null {
  return useContext(RoundSessionContext);
}

function units(value: string | null | undefined): bigint {
  return value && isDecimalString(value) ? toUnits(value) : 0n;
}

// Net result of one round: what it paid back less what it cost.
export function roundNet(stake: string | null | undefined, payout: string | null | undefined): bigint {
  return units(payout) - units(stake);
}

export function formatSigned(net: bigint, digits = 2): string {
  if (net === 0n) return formatDecimalString('0', digits);
  const abs = net < 0n ? -net : net;
  return `${net > 0n ? '+' : '−'}${formatDecimalString(fromUnits(abs), digits)}`;
}

export function RoundSessionProvider({ children }: { children: ReactNode }) {
  const [tally, setTally] = useState({ net: 0n, rounds: 0 });
  const [replay, setReplayState] = useState<ReplayAction | null>(null);

  const record = useCallback(
    (stake: string | null | undefined, payout: string | null | undefined) => {
      const net = roundNet(stake, payout);
      setTally((prev) => ({ net: prev.net + net, rounds: prev.rounds + 1 }));
    },
    []
  );

  const setReplay = useCallback((action: ReplayAction | null) => setReplayState(action), []);

  const value = useMemo<RoundSessionValue>(
    () => ({ net: tally.net, rounds: tally.rounds, record, replay, setReplay }),
    [tally, record, replay, setReplay]
  );

  return <RoundSessionContext.Provider value={value}>{children}</RoundSessionContext.Provider>;
}

// Lets the control that places bets offer itself as "play again". The latest
// run function is read through a ref so the registration only changes when
// what the button shows changes.
export function useRegisterReplay(action: ReplayAction | null) {
  const session = useRoundSession();
  const setReplay = session?.setReplay;
  const runRef = useRef<(() => void) | null>(null);
  runRef.current = action?.run ?? null;
  const amount = action?.amount ?? null;
  const currency = action?.currency;
  const disabled = action?.disabled ?? true;
  const present = action !== null;

  useEffect(() => {
    if (!setReplay) return;
    if (!present || amount === null) {
      setReplay(null);
      return;
    }
    setReplay({ run: () => runRef.current?.(), amount, currency, disabled });
  }, [setReplay, present, amount, currency, disabled]);

  useEffect(() => () => setReplay?.(null), [setReplay]);
}

const STYLE_ID = 'mj-session-pnl-styles';
const CSS = `
.mj-pnl { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 10px;
  font-size: 12px; font-weight: 700; line-height: 1.3; white-space: nowrap;
  color: var(--mj-muted); background: var(--mj-panel-2); border: 1px solid var(--mj-line);
  border-radius: var(--mj-r-pill); }
.mj-pnl b { font-family: var(--mj-num); font-size: 13px; font-weight: 800;
  font-variant-numeric: tabular-nums; color: var(--mj-text); }
.mj-pnl--up b { color: #22c55e; }
.mj-pnl--down b { color: #ef4444; }
.mj-pnl small { font-size: 11px; font-weight: 600; color: var(--mj-dim); }
`;

export function SessionPnl({ currency, className }: { currency?: string; className?: string }) {
  const session = useRoundSession();
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);
  if (!session) return null;
  const { net, rounds } = session;
  const tone = net > 0n ? ' mj-pnl--up' : net < 0n ? ' mj-pnl--down' : '';
  return (
    <span
      className={`mj-pnl${tone}${className ? ` ${className}` : ''}`}
      title={t('session.pnlHint')}
      aria-live="polite"
    >
      {t('session.pnl')}
      <b>
        {formatSigned(net)}
        {currency ? ` ${currency}` : ''}
      </b>
      <small>{t('session.rounds', { count: rounds })}</small>
    </span>
  );
}
