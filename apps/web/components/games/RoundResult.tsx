'use client';

import { useEffect, type ReactNode } from 'react';

import { CountUp, countUpMs } from '@/components/games/CountUp';
import { useStageFx } from '@/components/games/StageFx';
import { useLanguage } from '@/components/providers/LanguageProvider';
import {
  CrownIcon,
  FlameIcon,
  SparklesIcon,
  TrendingDownIcon,
} from '@/components/icons/ui';
import { formatDecimalString, fromUnits, isDecimalString, toUnits } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

export interface RoundResultProps {
  win: boolean;
  payout?: string | null;
  // The stake, so a loss can say how much it cost.
  stake?: string | null;
  currency?: string;
  multiplier?: number | null;
  detail?: ReactNode;
  badge?: ReactNode;
  title?: string;
  bust?: boolean;
}

const BIG_WIN = 10;


const STYLE_ID = 'mj-round-result-styles';
const CSS = `
.rres { position: relative; display: flex; align-items: center; gap: 12px; width: 100%;
  max-width: 400px; margin: 12px auto 0; padding: 12px 16px; box-sizing: border-box;
  text-align: left; border: 1px solid; border-radius: var(--mj-r-lg);
  animation: rres-pop .2s ease-out both; }
.rres--win { background: color-mix(in srgb, #22c55e 8%, var(--mj-panel)); border: 1px solid #22c55e; }
.rres--win.rres--big { background: color-mix(in srgb, var(--mj-gold) 8%, var(--mj-panel)); border-color: var(--mj-gold); }
.rres--lose { background: var(--mj-panel); border: 1px solid color-mix(in srgb, #ef4444 60%, var(--mj-line)); }

.rres__icon { position: relative; flex: none; display: grid; place-items: center;
  width: 48px; height: 48px; border-radius: var(--mj-r-pill); }
.rres--win .rres__icon { color: #052e16; background: #22c55e;
}
.rres--lose .rres__icon { color: #fff; background: var(--mj-red); }

.rres__ball { display: grid; place-items: center; width: 48px; height: 48px;
  font-family: var(--mj-num); font-size: 18px; font-weight: 800; color: #fff;
  font-variant-numeric: tabular-nums; border-radius: var(--mj-r-pill);
  border: 3px solid rgba(255,255,255,.85); box-sizing: border-box; }
.rres__ball--RED { background: #c8384a; }
.rres__ball--BLACK { background: #1c1f26; }
.rres__ball--GREEN { background: var(--mj-pos); }
.rres__icon:has(.rres__ball) { background: transparent; }


.rres__body { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.rres__title { font-family: var(--mj-display); font-size: 17px; font-weight: 700;
  line-height: 1.2; letter-spacing: -.01em; }
.rres--win .rres__title { color: #22c55e; }
.rres--big .rres__title { color: var(--mj-gold); }
.rres--lose .rres__title { color: #ef4444; }
.rres__amount { font-family: var(--mj-num); font-size: 24px; font-weight: 800; line-height: 1.15;
  font-variant-numeric: tabular-nums; color: var(--mj-text); white-space: nowrap;
  overflow: hidden; text-overflow: ellipsis; }
.rres__amount small { margin-left: 4px; font-size: 12px; font-weight: 700; color: var(--mj-muted); }
.rres__amount--lost { color: #ef4444; }
.rres__detail { font-size: 12.5px; line-height: 1.4; color: var(--mj-muted); }

.rres__mult { flex: none; padding: 4px 10px; font-family: var(--mj-num); font-size: 15px;
  font-weight: 800; font-variant-numeric: tabular-nums; border-radius: var(--mj-r-pill); }
.rres--win .rres__mult { color: #052e16; background: #22c55e; }
.rres--big .rres__icon, .rres--big .rres__mult { color: #2a1a03; background: var(--mj-gold); }
.rres--lose .rres__mult { color: var(--mj-red);
  background: color-mix(in srgb, var(--mj-red) 16%, transparent); }

.rres--big .rres__title { font-size: 20px; }
.rres--big .rres__amount { font-size: 28px; }

@keyframes rres-pop {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}
@media (max-width: 480px) {
  .rres { gap: 10px; padding: 10px 12px; }
  .rres__amount { font-size: 20px; }
  .rres--big .rres__amount { font-size: 24px; }
}
@media (prefers-reduced-motion: reduce) {
  .rres { animation: none; }
}
`;

function formatMultiplier(value: number): string {
  if (value >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return value.toFixed(2);
}

export function RouletteBall({ pocket, color }: { pocket: number; color: string }) {
  return <span className={`rres__ball rres__ball--${color}`}>{pocket}</span>;
}

export function RoundResult({
  win,
  payout = null,
  stake = null,
  currency,
  multiplier = null,
  detail,
  badge,
  title,
  bust = false,
}: RoundResultProps) {
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);

  const big = win && multiplier !== null && multiplier >= BIG_WIN;
  const heading =
    title ??
    (win ? (big ? t('result.bigWin') : t('result.win')) : bust ? t('result.bust') : t('result.lose'));
  const amount = win && payout && isDecimalString(payout) ? formatDecimalString(payout, 2) : null;
  // A loss costs the stake less anything the round handed back (a 0.5×
  // plinko bucket still returns half).
  const lostUnits =
    !win && stake && isDecimalString(stake)
      ? toUnits(stake) - (payout && isDecimalString(payout) ? toUnits(payout) : 0n)
      : null;
  const lostRaw = lostUnits !== null && lostUnits > 0n ? fromUnits(lostUnits) : null;
  const lost = lostRaw ? formatDecimalString(lostRaw, 2) : null;

  // Mounting is the reveal: the page renders this card only once the result
  // is on screen, so that is when the whole stage reacts.
  const playFx = useStageFx();
  useEffect(() => {
    playFx({ win, amount: win ? payout : lostRaw, currency, multiplier });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Icon = win ? (big ? CrownIcon : SparklesIcon) : bust ? FlameIcon : TrendingDownIcon;

  const classes = ['rres', win ? 'rres--win' : 'rres--lose', big ? 'rres--big' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes} role="status">
      <span className="rres__icon" aria-hidden="true">
        {badge ?? <Icon size={24} />}
      </span>

      <span className="rres__body">
        <span className="rres__title">{heading}</span>
        {amount && (
          <span className="rres__amount">
            +{payout ? <CountUp value={payout} durationMs={countUpMs(big)} /> : amount}
            {currency && <small>{currency}</small>}
          </span>
        )}
        {lost && (
          <span className="rres__amount rres__amount--lost">
            −{lost}
            {currency && <small>{currency}</small>}
          </span>
        )}
        {detail && <span className="rres__detail">{detail}</span>}
      </span>

      {multiplier !== null && (
        <span className="rres__mult">{formatMultiplier(multiplier)}×</span>
      )}
    </div>
  );
}

export default RoundResult;
