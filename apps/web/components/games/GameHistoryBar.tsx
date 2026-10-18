'use client';

import { useMemo } from 'react';

import type { GameType } from '@major/shared/types';

import { formatDecimalString, isDecimalString } from '@/lib/decimal';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

export interface GameHistoryEntry {
  id: string;
  multiplier: number;
  gameType?: GameType;
  payout?: string | null;
  createdAt?: number | string;
}

export interface GameHistoryBarProps {
  entries: GameHistoryEntry[];
  maxEntries?: number;
  onSelect?: (entry: GameHistoryEntry) => void;
  label?: string;
  emptyMessage?: string;
  locale?: string;
  className?: string;
}

type Tier = 'bust' | 'partial' | 'low' | 'mid' | 'high';

export function multiplierTier(multiplier: number): Tier {
  if (!Number.isFinite(multiplier) || multiplier <= 0) return 'bust';
  if (multiplier < 1) return 'partial';
  if (multiplier < 2) return 'low';
  if (multiplier < 10) return 'mid';
  return 'high';
}

const STYLE_ID = 'mj-history-bar-styles';
const CSS = `
.mj-hist { display: flex; align-items: center; gap: 10px; width: 100%;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
.mj-hist__label { flex: 0 0 auto; font-size: 11px; font-weight: 600; letter-spacing: .05em;
  text-transform: uppercase; color: var(--mj-dim); }
.mj-hist__scroll { position: relative; flex: 1 1 auto; min-width: 0; display: flex;
  gap: 6px; overflow-x: auto; padding: 2px 0; scrollbar-width: none;
  -ms-overflow-style: none; scroll-behavior: smooth; }
.mj-hist__scroll::-webkit-scrollbar { display: none; }
.mj-hist__badge { flex: 0 0 auto; padding: 4px 10px; font-size: 12.5px; font-weight: 700;
  font-variant-numeric: tabular-nums; line-height: 1.25; white-space: nowrap;
  border: 1px solid transparent; border-radius: var(--mj-r); background: var(--mj-panel-2); color: var(--mj-muted);
  animation: mj-hist-in .18s ease-out; }
.mj-hist__badge--button { cursor: pointer; transition: transform var(--mj-t), filter var(--mj-t); }
.mj-hist__badge--button:hover { transform: translateY(-1px); filter: brightness(1.15); }
.mj-hist__badge--button:focus-visible { outline: none; box-shadow: var(--mj-ring); }
.mj-hist__badge--bust { background: rgba(240,97,109,.14); border-color: rgba(240,97,109,.32); color: var(--mj-red); }
.mj-hist__badge--partial { background: rgba(240,146,97,.13); border-color: rgba(240,146,97,.3); color: #f09261; }
.mj-hist__badge--low { background: rgba(139,151,166,.14); border-color: rgba(139,151,166,.3); color: var(--mj-text); }
.mj-hist__badge--mid { background: rgba(59, 124, 255,.14); border-color: rgba(59, 124, 255,.32); color: var(--mj-accent); }
.mj-hist__badge--high { background: rgba(217, 164, 65,.16); border-color: rgba(217, 164, 65,.36); color: #d9a441; }
.mj-hist__empty { font-size: 12.5px; color: var(--mj-dim); }
@keyframes mj-hist-in { from { opacity: 0; transform: translateX(-6px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) {
  .mj-hist__badge { animation: none; }
  .mj-hist__badge--button { transition: none; }
  .mj-hist__scroll { scroll-behavior: auto; }
}
`;

function formatMultiplier(multiplier: number): string {
  if (!Number.isFinite(multiplier) || multiplier <= 0) return '0.00×';
  return `${multiplier.toFixed(2)}×`;
}

function describe(entry: GameHistoryEntry, locale?: string): string {
  const parts: string[] = [];
  if (entry.gameType) parts.push(entry.gameType);
  parts.push(formatMultiplier(entry.multiplier));
  if (entry.payout && isDecimalString(entry.payout)) {
    parts.push(`payout ${formatDecimalString(entry.payout, 2, locale)}`);
  }
  return parts.join(' · ');
}

export function GameHistoryBar({
  entries,
  maxEntries = 20,
  onSelect,
  label = 'Recent',
  emptyMessage = 'No rounds yet',
  locale,
  className,
}: GameHistoryBarProps) {
  useInjectedStyles(STYLE_ID, CSS);

  const visible = useMemo(
    () => (maxEntries > 0 ? entries.slice(0, maxEntries) : entries),
    [entries, maxEntries]
  );

  const interactive = typeof onSelect === 'function';

  return (
    <div className={className ? `mj-hist ${className}` : 'mj-hist'}>
      {label && <span className="mj-hist__label">{label}</span>}

      {visible.length === 0 ? (
        <span className="mj-hist__empty">{emptyMessage}</span>
      ) : (
        <div
          className="mj-hist__scroll"
          role="list"
          aria-label={`${label} game results, newest first`}
        >
          {visible.map((entry) => {
            const tier = multiplierTier(entry.multiplier);
            const text = formatMultiplier(entry.multiplier);
            const title = describe(entry, locale);
            const classes = [
              'mj-hist__badge',
              `mj-hist__badge--${tier}`,
              interactive ? 'mj-hist__badge--button' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div role="listitem" key={entry.id} style={{ display: 'contents' }}>
                {interactive ? (
                  <button
                    type="button"
                    className={classes}
                    title={title}
                    aria-label={`${title}. View fairness proof.`}
                    onClick={() => onSelect!(entry)}
                  >
                    {text}
                  </button>
                ) : (
                  <span className={classes} title={title} aria-label={title}>
                    {text}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default GameHistoryBar;
