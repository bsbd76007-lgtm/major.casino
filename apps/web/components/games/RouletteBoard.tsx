'use client';

import { pocketColor } from '@/components/canvas/RouletteCanvas';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

const STYLE_ID = 'mj-roulette-board-styles';
const CSS = `
.rbd { display: flex; flex-direction: column; gap: 12px; padding: 12px; background: #0d1512;
  border: 1px solid #1f3a2e; border-radius: var(--mj-r-lg); }
.rbd__top { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; align-items: center; }
.rbd__last { display: grid; place-items: center; width: 64px; height: 64px; font-family: var(--mj-num);
  font-size: 28px; font-weight: 700; color: #fff; border: 2px solid #f0d58c; border-radius: var(--mj-r); }
.rbd__last--empty { color: #6f8a7d; border-color: #2a4a3b; background: #0f1c17; }
.rbd__facts { display: flex; flex-wrap: wrap; gap: 6px; }
.rbd__fact { padding: 4px 8px; font-size: 12px; font-weight: 700; color: #d8e6df; background: #13241d;
  border: 1px solid #24443a; border-radius: var(--mj-r); }
.rbd__title { margin: 0 0 4px; font-size: 12px; font-weight: 700; color: #9fb8ab; }
.rbd__cols { display: grid; grid-template-columns: minmax(0, 1fr) 32px minmax(0, 1fr); gap: 4px;
  max-height: 156px; overflow-y: auto; scrollbar-width: thin; }
.rbd__row { display: contents; }
.rbd__cell { display: grid; place-items: center; height: 24px; font-family: var(--mj-num); font-size: 12px;
  font-weight: 700; color: #f7f3ea; border-radius: 4px; }
.rbd__cell--RED { background: #b3202f; justify-self: end; width: 36px; }
.rbd__cell--BLACK { background: #17171c; border: 1px solid #2e2e36; justify-self: start; width: 36px; }
.rbd__cell--GREEN { background: #0f8a4f; }
.rbd__cell--new { outline: 2px solid #f0d58c; outline-offset: -2px; }
.rbd__split { display: flex; flex-direction: column; gap: 6px; }
.rbd__bar { display: flex; height: 20px; overflow: hidden; font-family: var(--mj-num); font-size: 11px;
  font-weight: 700; color: #fff; border-radius: 4px; background: #13241d; }
.rbd__bar span { display: grid; place-items: center; min-width: 0; white-space: nowrap; overflow: hidden; }
.rbd__bar-label { display: flex; justify-content: space-between; font-size: 11px; color: #9fb8ab; }
.rbd__empty { margin: 0; font-size: 12.5px; color: #6f8a7d; }
`;

const RED = '#b3202f';
const BLACK = '#26262e';
const GREEN = '#0f8a4f';
const SIDE_A = '#2f6f8f';
const SIDE_B = '#6b4f8f';

function Split({
  label,
  parts,
}: {
  label: [string, string];
  parts: Array<{ value: number; colour: string; text: string }>;
}) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div className="rbd__bar-label">
        <span>{label[0]}</span>
        <span>{label[1]}</span>
      </div>
      <div className="rbd__bar" role="img" aria-label={parts.map((p) => `${p.text} ${p.value}`).join(', ')}>
        {parts.map((p) =>
          p.value > 0 ? (
            <span key={p.text} style={{ width: `${(p.value / total) * 100}%`, background: p.colour }}>
              {Math.round((p.value / total) * 100)}%
            </span>
          ) : null
        )}
      </div>
    </div>
  );
}

/**
 * The results board beside the wheel: the last number with what it was, the
 * history laid out in red / zero / black columns like a casino marquee, and how
 * the recent spins split. Every number shown is a past, settled result; the
 * board never suggests a "due" outcome — each spin is independent.
 */
export function RouletteBoard({ history, statsWindow }: { history: number[]; statsWindow: number }) {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const last = history[0];

  const facts =
    last === undefined
      ? []
      : last === 0
        ? [t('rouletteBoard.zero')]
        : [
            t(`result.${pocketColor(last).toLowerCase()}`),
            last % 2 === 0 ? t('rouletteBoard.even') : t('rouletteBoard.odd'),
            last <= 18 ? '1–18' : '19–36',
            t('rouletteBoard.dozen', { n: Math.ceil(last / 12) }),
          ];

  const recent = history.slice(0, statsWindow);
  const count = (pred: (n: number) => boolean) => recent.filter(pred).length;
  const reds = count((n) => n !== 0 && pocketColor(n) === 'RED');
  const blacks = count((n) => n !== 0 && pocketColor(n) === 'BLACK');
  const zeros = count((n) => n === 0);
  const odd = count((n) => n !== 0 && n % 2 === 1);
  const even = count((n) => n !== 0 && n % 2 === 0);
  const low = count((n) => n >= 1 && n <= 18);
  const high = count((n) => n >= 19);

  return (
    <div className="rbd">
      <div className="rbd__top">
        <div
          className={last === undefined ? 'rbd__last rbd__last--empty' : 'rbd__last'}
          style={last === undefined ? undefined : { background: last === 0 ? GREEN : pocketColor(last) === 'RED' ? RED : '#17171c' }}
          aria-live="polite"
        >
          {last ?? '–'}
        </div>
        <div>
          <p className="rbd__title">{t('rouletteBoard.last')}</p>
          {last === undefined ? (
            <p className="rbd__empty">{t('gameUi.rouletteNoSpins')}</p>
          ) : (
            <div className="rbd__facts">
              {facts.map((f) => (
                <span key={f} className="rbd__fact">
                  {f}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {history.length > 0 && (
        <>
          <div>
            <p className="rbd__title">{t('gameUi.rouletteRecent')}</p>
            <div className="rbd__cols">
              {history.map((n, i) => {
                const colour = n === 0 ? 'GREEN' : pocketColor(n);
                const cls = `rbd__cell rbd__cell--${colour}${i === 0 ? ' rbd__cell--new' : ''}`;
                return (
                  <div className="rbd__row" key={`${i}-${n}`}>
                    {colour === 'RED' ? <span className={cls}>{n}</span> : <span />}
                    {colour === 'GREEN' ? <span className={cls}>{n}</span> : <span />}
                    {colour === 'BLACK' ? <span className={cls}>{n}</span> : <span />}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rbd__split">
            <p className="rbd__title">{t('rouletteBoard.lastSpins', { count: recent.length })}</p>
            <Split
              label={[t('result.red'), t('result.black')]}
              parts={[
                { value: reds, colour: RED, text: t('result.red') },
                { value: zeros, colour: GREEN, text: '0' },
                { value: blacks, colour: BLACK, text: t('result.black') },
              ]}
            />
            <Split
              label={[t('rouletteBoard.odd'), t('rouletteBoard.even')]}
              parts={[
                { value: odd, colour: SIDE_A, text: t('rouletteBoard.odd') },
                { value: zeros, colour: GREEN, text: '0' },
                { value: even, colour: SIDE_B, text: t('rouletteBoard.even') },
              ]}
            />
            <Split
              label={['1–18', '19–36']}
              parts={[
                { value: low, colour: SIDE_A, text: '1–18' },
                { value: zeros, colour: GREEN, text: '0' },
                { value: high, colour: SIDE_B, text: '19–36' },
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default RouletteBoard;
