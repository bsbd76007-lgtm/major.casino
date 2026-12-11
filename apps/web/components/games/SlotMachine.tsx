'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  BET_LIMITS,
  SLOTS_PAYLINES,
  SLOTS_PAYLINE_NAMES,
  SLOTS_PAYTABLE,
  SLOTS_REELS,
  SLOTS_ROWS,
  SLOTS_SYMBOLS,
} from '@major/shared/constants';

import { CountUp } from '@/components/games/CountUp';
import { GameHistoryBar, type GameHistoryEntry } from '@/components/games/GameHistoryBar';
import { RoundResult } from '@/components/games/RoundResult';
import {
  RoundSessionProvider,
  SessionPnl,
  useRegisterReplay,
} from '@/components/games/RoundSession';
import { SoundToggle } from '@/components/games/SoundToggle';
import { StageFxLayer } from '@/components/games/StageFx';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { openPanel } from '@/lib/appPanels';
import { ApiError, apiJson } from '@/lib/api';
import { consumedAsSessionExpiry } from '@/lib/sessionExpiry';
import {
  clampDecimal,
  compareDecimal,
  divideDecimal,
  formatDecimalString,
  fromUnits,
  isDecimalString,
  multiplyDecimal,
  safeDecimal,
  STAKE_DECIMALS,
  sanitizeDecimalInput,
  toFixedDecimal,
  toUnits,
} from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useCanvasRenderer, type CanvasFrame } from '@/lib/useCanvasRenderer';
import { useInjectedStyles } from '@/lib/useInjectedStyles';
import { useLanguage } from '@/components/providers/LanguageProvider';

import {
  DEFAULT_SOUNDS,
  SETTLE_TRAVEL,
  STRIP_LENGTH,
  TIMING,
  type Reel,
  type ReelPhase,
  type SlotSounds,
  type SlotSpinResponse,
} from './slotMachine/choreography';
import {
  NEON,
  SLOT_FONT,
  SYMBOL_COLOURS,
  SYMBOL_LABEL,
  drawSymbol,
  easeOutBack,
  makeStrip,
} from './slotMachine/symbols';
import { CSS, STYLE_ID } from './slotMachine/styles';
import { roundedRect } from '@/lib/canvasShapes';

export type { SlotSounds, SlotSpinResponse } from './slotMachine/choreography';


type Phase = 'IDLE' | 'SPINNING' | 'RESULT';

// Win tiers, by the spin's total multiple of the bet. Purely presentation:
// the server has already settled the amount being shown.
const WIN_TIERS = [
  { at: 50, key: 'result.epicWin', tier: 'epic', ms: 5200 },
  { at: 25, key: 'result.megaWin', tier: 'mega', ms: 4200 },
  { at: 10, key: 'result.bigWin', tier: 'big', ms: 3200 },
] as const;

const INSUFFICIENT = 'Not enough balance for this bet';
const MAX_HISTORY = 40;
const LIGHTS = 18;

interface LitLine {
  cells: Array<[number, number]>;
  lineIndex: number;
  payout: string;
}

export interface SlotMachineProps {
  sounds?: Partial<SlotSounds>;
}

export default function SlotMachine(props: SlotMachineProps = {}) {
  return (
    <RoundSessionProvider>
      <SlotMachineGame {...props} />
    </RoundSessionProvider>
  );
}

function SlotMachineGame({ sounds }: SlotMachineProps) {
  const { t } = useLanguage();
  useInjectedStyles(STYLE_ID, CSS);

  const { balance: wallet, holdBalance } = useGameSocket();
  const holdRef = useRef(holdBalance);
  holdRef.current = holdBalance;
  useEffect(() => () => holdRef.current(null), []);

  const [bet, setBet] = useState<string>('1.00');
  const [phase, setPhase] = useState<Phase>('IDLE');
  const [result, setResult] = useState<SlotSpinResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsFunds, setNeedsFunds] = useState(false);
  const [history, setHistory] = useState<GameHistoryEntry[]>([]);
  const [bigWinDone, setBigWinDone] = useState(false);
  const [skipCount, setSkipCount] = useState(false);
  const spinSeqRef = useRef(0);

  const audio = useMemo<SlotSounds>(() => ({ ...DEFAULT_SOUNDS, ...sounds }), [sounds]);
  const audioRef = useRef(audio);
  audioRef.current = audio;

  const reelsRef = useRef<Reel[]>(
    Array.from({ length: SLOTS_REELS }, () => ({
      strip: makeStrip(),
      offset: 0,
      velocity: 0,
      phase: 'idle' as ReelPhase,
      settleAt: null,
      settleFrom: 0,
      settleTo: 0,
      settleStartedAt: 0,
      landing: null,
      lastTick: 0,
    }))
  );
  const spinStartedAtRef = useRef(0);
  const winLinesRef = useRef<LitLine[]>([]);
  const resolvedAtRef = useRef<number | null>(null);
  const chimedRef = useRef(-1);
  const settledRef = useRef(true);
  const pendingResultRef = useRef<SlotSpinResponse | null>(null);

  const balance = wallet.balance;
  const busy = phase === 'SPINNING';

  const safeBet = useMemo(() => safeDecimal(bet, BET_LIMITS.min), [bet]);

  const betError = useMemo(() => {
    if (!isDecimalString(bet.trim())) return null;
    if (compareDecimal(safeBet, BET_LIMITS.min) < 0) {
      return `Minimum bet is ${formatDecimalString(BET_LIMITS.min, 2)}`;
    }
    if (compareDecimal(safeBet, BET_LIMITS.max) > 0) {
      return `Maximum bet is ${formatDecimalString(BET_LIMITS.max, 2)}`;
    }
    if (balance !== null && compareDecimal(safeBet, balance) > 0) {
      return INSUFFICIENT;
    }
    return null;
  }, [bet, safeBet, balance]);

  const betReady = useMemo(
    () => isDecimalString(bet.trim()) && betError === null,
    [bet, betError]
  );

  const maxBet = useMemo(() => {
    if (balance === null) return BET_LIMITS.max;
    return compareDecimal(balance, BET_LIMITS.max) < 0 ? balance : BET_LIMITS.max;
  }, [balance]);

  const adjust = useCallback((next: string) => {
    const clamped = clampDecimal(next, BET_LIMITS.min, BET_LIMITS.max);
    setBet(toFixedDecimal(clamped, 2));
  }, []);

  const spin = useCallback(async () => {
    if (busy || !betReady) return;

    const now = performance.now();
    setError(null);
    setNeedsFunds(false);
    setResult(null);
    setBigWinDone(false);
    setSkipCount(false);
    spinSeqRef.current += 1;
    setPhase('SPINNING');
    winLinesRef.current = [];
    resolvedAtRef.current = null;
    chimedRef.current = -1;
    settledRef.current = false;
    pendingResultRef.current = null;
    spinStartedAtRef.current = now;

    for (const reel of reelsRef.current) {
      reel.strip = makeStrip();
      reel.phase = 'accelerating';
      reel.settleAt = null;
      reel.landing = null;
      reel.velocity = 0;
    }
    audioRef.current.onSpinStart();
    // The server answers with the credited balance before the reels stop;
    // show only the stake leaving until they do.
    if (balance && isDecimalString(balance)) {
      const left = toUnits(balance) - toUnits(safeDecimal(bet, BET_LIMITS.min));
      holdBalance(fromUnits(left > 0n ? left : 0n));
    }

    try {
      const response = await apiJson<SlotSpinResponse>('api/games/slots/spin', {
        method: 'POST',
        body: JSON.stringify({ betAmount: toFixedDecimal(safeDecimal(bet, BET_LIMITS.min), 2) }),
      });

      const readyAt = Math.max(
        performance.now(),
        spinStartedAtRef.current + TIMING.minSpinMs
      );
      // Every reel gets the same rhythm on every spin, whatever the result —
      // the pace never hints at what is coming.
      reelsRef.current.forEach((reel, index) => {
        reel.landing = response.reelMatrix[index] ?? [];
        reel.settleAt = readyAt + index * TIMING.stagger;
      });

      pendingResultRef.current = response;
    } catch (err) {
      if (consumedAsSessionExpiry(err)) return;

      const message =
        err instanceof ApiError
          ? err.message
          : 'Could not reach the game server. No bet was placed';
      if (err instanceof ApiError && err.status === 402) setNeedsFunds(true);
      setError(message);
      holdBalance(null);
      setPhase('IDLE');
      const stopAt = performance.now();
      reelsRef.current.forEach((reel, index) => {
        reel.landing = null;
        reel.settleAt = stopAt + index * 90;
      });
      settledRef.current = true;
    }
  }, [busy, betReady, bet, balance, holdBalance]);

  useRegisterReplay(
    isDecimalString(bet)
      ? { run: () => void spin(), amount: bet, currency: wallet.currency, disabled: busy || !betReady }
      : null
  );

  const draw = useCallback(({ ctx, width, height, delta }: CanvasFrame) => {
    const now = performance.now();
    const dt = Math.min(delta, 50) / 1000;

    const cellW = width / SLOTS_REELS;
    const cellH = height / SLOTS_ROWS;
    const symbolSize = Math.min(cellW, cellH) * 0.74;

    let allStopped = true;
    reelsRef.current.forEach((reel, reelIndex) => {
      switch (reel.phase) {
        case 'accelerating': {
          const t = Math.min(1, (now - spinStartedAtRef.current) / TIMING.accelerateMs);
          reel.velocity = TIMING.topSpeed * t * t;
          if (t >= 1) reel.phase = 'spinning';
          reel.offset += reel.velocity * dt;
          allStopped = false;
          break;
        }
        case 'spinning': {
          reel.offset += reel.velocity * dt;
          if (reel.settleAt !== null && now >= reel.settleAt) {
            // Braking starts: the settled column goes in SETTLE_TRAVEL rows
            // ahead, below the window, and the reel rolls down onto it.
            const target = Math.floor(reel.offset) + SETTLE_TRAVEL;
            if (reel.landing) {
              for (let row = 0; row < SLOTS_ROWS; row += 1) {
                const symbol = reel.landing[row];
                if (symbol) reel.strip[(target + row) % STRIP_LENGTH] = symbol;
              }
            }
            reel.phase = 'settling';
            reel.settleStartedAt = now;
            reel.settleFrom = reel.offset;
            reel.settleTo = target;
            reel.lastTick = Math.floor(reel.offset);
          }
          allStopped = false;
          break;
        }
        case 'settling': {
          const t = Math.min(1, (now - reel.settleStartedAt) / TIMING.settleMs);
          const eased = easeOutBack(t, TIMING.overshoot);
          reel.offset = reel.settleFrom + (reel.settleTo - reel.settleFrom) * eased;
          reel.velocity = ((reel.settleTo - reel.settleFrom) * (1 - t)) / (TIMING.settleMs / 1000);
          // A click for each symbol that rolls past as the reel slows.
          const passed = Math.floor(reel.offset);
          if (passed > reel.lastTick && t < 0.85) {
            reel.lastTick = passed;
            sfx('tick');
          }
          if (t >= 1) {
            reel.offset = reel.settleTo;
            reel.velocity = 0;
            reel.phase = 'stopped';
            audioRef.current.onReelStop(reelIndex);
          } else {
            allStopped = false;
          }
          break;
        }
        default:
          break;
      }
    });

    if (allStopped && !settledRef.current) {
      settledRef.current = true;
      const pending = pendingResultRef.current;
      if (pending) {
        winLinesRef.current = pending.winningLines.map((line) => ({
          cells: line.cells,
          lineIndex: line.lineIndex,
          payout: line.payout,
        }));
        resolvedAtRef.current = now;
        setResult(pending);
        setPhase('RESULT');
        setHistory((prev) =>
          [
            {
              id: pending.sessionId,
              multiplier: pending.multiplier,
              gameType: 'SLOTS' as const,
              payout: pending.totalWin,
            },
            ...prev,
          ].slice(0, MAX_HISTORY)
        );
        holdRef.current(null);
        if (compareDecimal(pending.totalWin, '0') > 0) audioRef.current.onWin(pending.totalWin);
        else audioRef.current.onLose();
      }
    }

    // ---- Win presentation state -------------------------------------------
    const lines = winLinesRef.current;
    const since = resolvedAtRef.current === null ? -1 : now - resolvedAtRef.current;
    const presenting = lines.length > 0 && since >= 0;
    const tracing = presenting && since < TIMING.traceMs;
    const activeIndex =
      presenting && !tracing
        ? Math.floor((since - TIMING.traceMs) / TIMING.lineMs) % lines.length
        : -1;
    const active = activeIndex >= 0 ? lines[activeIndex] : null;
    // Chime each line the first time round only.
    if (active && activeIndex > chimedRef.current && since < TIMING.traceMs + lines.length * TIMING.lineMs) {
      chimedRef.current = activeIndex;
      sfx('line', 1 + activeIndex * 0.06);
    }
    const litCells = new Set(
      (active ? [active] : lines).flatMap((line) => line.cells.map(([r, c]) => `${r}:${c}`))
    );
    const anyWin = new Set(lines.flatMap((line) => line.cells.map(([r, c]) => `${r}:${c}`)));
    const lineStart = active ? since - TIMING.traceMs - activeIndex * TIMING.lineMs : 0;
    const pulse = presenting ? 1 + 0.07 * Math.max(0, Math.sin((since / 1000) * Math.PI * 3)) : 1;

    // ---- Reels --------------------------------------------------------------
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, width, height);

    for (let reelIndex = 0; reelIndex < SLOTS_REELS; reelIndex += 1) {
      const reel = reelsRef.current[reelIndex];
      const x = reelIndex * cellW;

      const inset = Math.max(3, cellW * 0.035);
      // The drum: lit in the middle, falling away top and bottom (slots are
      // the one place gradients are allowed — see CLAUDE.md).
      const drum = ctx.createLinearGradient(0, 0, 0, height);
      drum.addColorStop(0, '#0a0e15');
      drum.addColorStop(0.5, '#1c2533');
      drum.addColorStop(1, '#0a0e15');
      ctx.fillStyle = drum;
      ctx.fillRect(x + inset, 0, cellW - inset * 2, height);
      // Side ribs, so the strip reads as a turning cylinder.
      const ribs = ctx.createLinearGradient(x + inset, 0, x + cellW - inset, 0);
      ribs.addColorStop(0, 'rgba(255,255,255,.06)');
      ribs.addColorStop(0.12, 'rgba(255,255,255,0)');
      ribs.addColorStop(0.88, 'rgba(0,0,0,0)');
      ribs.addColorStop(1, 'rgba(0,0,0,.35)');
      ctx.fillStyle = ribs;
      ctx.fillRect(x + inset, 0, cellW - inset * 2, height);

      const fractional = reel.offset - Math.floor(reel.offset);
      const base = Math.floor(reel.offset);
      const blur = Math.min(1, Math.abs(reel.velocity) / TIMING.topSpeed);
      const ghosts = blur > 0.04 ? Math.round(2 + blur * 5) : 1;

      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, cellW, height);
      ctx.clip();

      for (let row = -1; row <= SLOTS_ROWS; row += 1) {
        const symbol = reel.strip[(base + row + STRIP_LENGTH * 2) % STRIP_LENGTH];
        if (!symbol) continue;
        const cy = (row - fractional + 0.5) * cellH;
        const cx = x + cellW / 2;
        const key = `${reelIndex}:${row}`;
        const stopped = reel.phase === 'stopped';
        const isLit = stopped && presenting && litCells.has(key);
        const isDim = stopped && presenting && !isLit;

        const tile = Math.min(cellW, cellH) * 0.88;
        const lip = Math.max(2, tile * 0.04);
        const top = cy - tile / 2;
        roundedRect(ctx, cx - tile / 2, top + lip, tile, tile, tile * 0.14);
        ctx.fillStyle = '#05070b';
        ctx.fill();
        // A bevelled tile: lit from above, a gold one when it is part of a win.
        const face = ctx.createLinearGradient(0, top, 0, top + tile);
        face.addColorStop(0, isLit ? '#4a3a17' : '#2a3444');
        face.addColorStop(0.55, isLit ? '#2c2210' : '#1a212c');
        face.addColorStop(1, isLit ? '#1c1508' : '#121821');
        roundedRect(ctx, cx - tile / 2, top, tile, tile, tile * 0.14);
        ctx.fillStyle = face;
        ctx.fill();
        ctx.strokeStyle = isLit ? 'rgba(240,203,133,.55)' : 'rgba(255,255,255,.07)';
        ctx.lineWidth = Math.max(1, tile * 0.018);
        ctx.stroke();

        if (ghosts === 1) {
          const grow = isLit && (active || tracing) ? pulse : 1;
          const glint = isLit ? 0.5 + 0.5 * Math.abs(Math.sin(since / 260 + reelIndex)) : 0;
          // Settled symbols cast a soft shadow onto their tile.
          ctx.save();
          if (stopped) {
            ctx.shadowColor = 'rgba(0,0,0,.6)';
            ctx.shadowBlur = tile * 0.09;
            ctx.shadowOffsetY = tile * 0.04;
          }
          drawSymbol(ctx, symbol, cx, cy, symbolSize * grow, stopped ? 1 : 0.92, glint);
          ctx.restore();
          // Gloss: a soft highlight over the top of the tile.
          const gloss = ctx.createLinearGradient(0, top, 0, top + tile * 0.55);
          gloss.addColorStop(0, 'rgba(255,255,255,.16)');
          gloss.addColorStop(1, 'rgba(255,255,255,0)');
          roundedRect(ctx, cx - tile / 2 + lip, top + lip, tile - lip * 2, tile * 0.5, tile * 0.12);
          ctx.fillStyle = gloss;
          ctx.fill();
          if (isLit) {
            roundedRect(ctx, cx - tile / 2, cy - tile / 2, tile, tile, tile * 0.14);
            ctx.strokeStyle = active ? NEON[active.lineIndex % NEON.length] : '#e0b055';
            ctx.lineWidth = Math.max(2, tile * 0.045);
            ctx.stroke();
          }
          if (isDim) {
            roundedRect(ctx, cx - tile / 2, cy - tile / 2, tile, tile, tile * 0.14);
            ctx.fillStyle = anyWin.has(key) ? 'rgba(7,9,13,.35)' : 'rgba(7,9,13,.6)';
            ctx.fill();
          }
        } else {
          const spread = cellH * blur * 0.55;
          for (let g = 0; g < ghosts; g += 1) {
            const k = g / (ghosts - 1) - 0.5;
            drawSymbol(ctx, symbol, cx, cy + k * spread, symbolSize, 0.85 / ghosts + 0.08);
          }
        }
      }
      ctx.restore();

      // Curved glass: the drum turns away from the eye top and bottom.
      const glass = ctx.createLinearGradient(0, 0, 0, height);
      glass.addColorStop(0, 'rgba(0,0,0,.62)');
      glass.addColorStop(0.2, 'rgba(0,0,0,0)');
      glass.addColorStop(0.8, 'rgba(0,0,0,0)');
      glass.addColorStop(1, 'rgba(0,0,0,.62)');
      ctx.fillStyle = glass;
      ctx.fillRect(x + inset, 0, cellW - inset * 2, height);

      if (reelIndex > 0) {
        // Polished gold divider between reels.
        ctx.fillStyle = '#1a1408';
        ctx.fillRect(x - 4, 0, 8, height);
        const rail = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
        rail.addColorStop(0, '#5a4520');
        rail.addColorStop(0.5, '#f6dc9c');
        rail.addColorStop(1, '#7a5a1e');
        ctx.fillStyle = rail;
        ctx.fillRect(x - 3, 0, 6, height);
      }
    }

    // A sheen across the glass of the whole window.
    const sheen = ctx.createLinearGradient(0, 0, 0, height * 0.38);
    sheen.addColorStop(0, 'rgba(255,255,255,.10)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height * 0.38);

    // ---- Paylines ------------------------------------------------------------
    if (presenting) {
      const drawLine = (line: LitLine, progress: number, alpha: number, width: number) => {
        const rows = SLOTS_PAYLINES[line.lineIndex];
        if (!rows) return;
        const points = rows.map((row, reelIndex) => [reelIndex * cellW + cellW / 2, (row + 0.5) * cellH] as const);
        const span = (points.length - 1) * Math.max(0, Math.min(1, progress));
        const colour = NEON[line.lineIndex % NEON.length];
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        // A dark casing under the colour keeps the line legible on any symbol.
        for (const [stroke, w] of [['rgba(7,9,13,.85)', width * 1.9], [colour, width]] as const) {
          ctx.beginPath();
          ctx.moveTo(points[0][0], points[0][1]);
          for (let i = 1; i <= Math.ceil(span); i += 1) {
            const k = Math.min(1, span - (i - 1));
            const [px, py] = points[i - 1];
            const [nx, ny] = points[i];
            ctx.lineTo(px + (nx - px) * k, py + (ny - py) * k);
          }
          ctx.strokeStyle = stroke;
          ctx.lineWidth = w;
          ctx.stroke();
        }
        ctx.restore();
        return points;
      };

      const stroke = Math.max(3, cellH * 0.05);
      if (tracing) {
        lines.forEach((line) => drawLine(line, since / TIMING.traceMs, 0.9, stroke));
      } else if (active) {
        lines.forEach((line) => {
          if (line !== active) drawLine(line, 1, 0.18, stroke * 0.7);
        });
        const points = drawLine(active, Math.min(1, lineStart / 260), 1, stroke * 1.15);
        // The line's own award, on a plate over its middle reel.
        if (points && lineStart > 160) {
          const [mx, my] = points[Math.floor(points.length / 2)];
          const label = `+${formatDecimalString(active.payout, 2)}`;
          const fontPx = Math.max(12, cellH * 0.17);
          ctx.font = `800 ${fontPx}px ${SLOT_FONT.num}`;
          const textW = ctx.measureText(label).width;
          const padX = fontPx * 0.6;
          const plateH = fontPx * 1.6;
          const rise = Math.min(1, (lineStart - 160) / 220);
          ctx.save();
          ctx.globalAlpha = rise;
          roundedRect(ctx, mx - textW / 2 - padX, my - plateH / 2 - (1 - rise) * 8, textW + padX * 2, plateH, plateH / 2);
          ctx.fillStyle = '#0d1016';
          ctx.fill();
          ctx.strokeStyle = NEON[active.lineIndex % NEON.length];
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, mx, my - (1 - rise) * 8 + 1);
          ctx.restore();
        }
      }

      // Line number tabs on the left edge.
      (active ? [active] : lines).forEach((line, i) => {
        const rows = SLOTS_PAYLINES[line.lineIndex];
        if (!rows) return;
        const colour = NEON[line.lineIndex % NEON.length];
        const tab = Math.max(14, cellH * 0.16);
        const ty = (rows[0] + 0.5) * cellH - tab / 2 + i * 2;
        roundedRect(ctx, 2, ty, tab, tab, tab * 0.3);
        ctx.fillStyle = colour;
        ctx.fill();
        ctx.fillStyle = '#07090d';
        ctx.font = `800 ${tab * 0.7}px ${SLOT_FONT.num}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${line.lineIndex + 1}`, 2 + tab / 2, ty + tab / 2 + 1);
      });
    }
  }, []);

  const canvasRef = useCanvasRenderer(draw);

  const totalWin = result?.totalWin ?? '0';
  const hasWin = compareDecimal(totalWin, '0') > 0;
  const tier =
    phase === 'RESULT' && result && hasWin
      ? WIN_TIERS.find((entry) => result.multiplier >= entry.at) ?? null
      : null;
  const showBigWin = tier !== null && !bigWinDone;
  // The chips describe the spin on screen: its stake, not the field, which
  // may already hold the next bet.
  const shownBet = phase === 'RESULT' && result ? result.betAmount : bet;

  const lights = useMemo(() => Array.from({ length: LIGHTS }, (_, i) => i), []);

  return (
    <div className="slot neu">
      <StageFxLayer
        winPanelBelow={WIN_TIERS[WIN_TIERS.length - 1].at}
        className={`slot__cabinet${phase === 'RESULT' && hasWin ? ' slot__cabinet--win' : ''}${
          busy ? ' slot__cabinet--spin' : ''
        }`}
      >
        <div className="slot__marquee">
          <h2 className="slot__title">{t('gameUi.slotsTitle')}</h2>
          <SoundToggle />
          <div className="slot__meta">
            <span className="slot__chip">Bet {formatDecimalString(shownBet, 2)}</span>
            <span className={`slot__chip${hasWin ? ' slot__chip--win' : ''}`}>
              Win {formatDecimalString(totalWin, 2)}
            </span>
          </div>
        </div>

        <div className="slot__lights" aria-hidden="true">
          {lights.map((i) => (
            <span key={i} className="slot__bulb" style={{ animationDelay: `${(i % 3) * 0.12}s` }} />
          ))}
        </div>

        <div className="slot__frame">
          <div className="slot__screen">
            <canvas ref={canvasRef} className="slot__canvas" />
            {showBigWin && result && tier && (
              <button
                type="button"
                className={`slot__bigwin slot__bigwin--${tier.tier}`}
                onClick={() => (skipCount ? setBigWinDone(true) : setSkipCount(true))}
                aria-label={t('result.tapToSkip')}
              >
                <span className="slot__bigwin-title">{t(tier.key)}</span>
                <b>
                  <CountUp
                    key={skipCount ? 'skip' : 'run'}
                    value={result.totalWin}
                    durationMs={skipCount ? 1 : tier.ms}
                    ticking={!skipCount}
                    onDone={() => window.setTimeout(() => setBigWinDone(true), 1600)}
                  />{' '}
                  <small>{wallet.currency}</small>
                </b>
                <span className="slot__bigwin-mult">{result.multiplier.toFixed(2)}×</span>
                <span className="slot__bigwin-hint">{t('result.tapToSkip')}</span>
              </button>
            )}
          </div>
        </div>

        {phase === 'RESULT' && result && (
          <RoundResult
            key={spinSeqRef.current}
            win={hasWin}
            payout={totalWin}
            stake={result.betAmount}
            currency={wallet.currency}
            multiplier={hasWin ? result.multiplier : null}
            detail={
              hasWin
                ? t('gameUi.slotsLinesWon', { count: result.winningLines.length })
                : t('gameUi.slotsNoLine')
            }
          />
        )}
      </StageFxLayer>

      <div className="slot__panel">
        <div className="slot__session">
          <SessionPnl currency={wallet.currency} />
        </div>
        <GameHistoryBar entries={history} label={t('session.recent')} emptyMessage="No rounds yet" />
        <div>
          <label className="slot__label" htmlFor="slot-bet">
            <span>{t('gameUi.betAmount')}</span>
            <b>
              {wallet.hasSynced ? `${wallet.formatted} ${wallet.currency}` : '—'}
            </b>
          </label>
          <div className="slot__inputs">
            <input
              id="slot-bet"
              className="slot__input"
              type="text"
              inputMode="decimal"
              value={bet}
              disabled={busy}
              aria-invalid={betError !== null}
              onChange={(e) => setBet(sanitizeDecimalInput(e.target.value, STAKE_DECIMALS))}
              onBlur={() => adjust(bet === '' ? BET_LIMITS.min : bet)}
            />
          </div>
          <div className="slot__quick">
            <button
              type="button"
              className="slot__mod"
              disabled={busy}
              onClick={() => adjust(BET_LIMITS.min)}
            >
              Min
            </button>
            <button
              type="button"
              className="slot__mod"
              disabled={busy}
              onClick={() => adjust(divideDecimal(bet, 2n))}
            >
              ½
            </button>
            <button
              type="button"
              className="slot__mod"
              disabled={busy}
              onClick={() => adjust(multiplyDecimal(bet, 2n))}
            >
              2x
            </button>
            <button
              type="button"
              className="slot__mod"
              disabled={busy}
              onClick={() => adjust(maxBet)}
            >
              Max
            </button>
          </div>
        </div>

        <button
          type="button"
          className={`slot__spin${busy ? ' slot__spin--busy' : ''}`}
          onClick={spin}
          disabled={busy || !betReady}
        >
          {busy ? 'Spinning…' : 'Spin'}
        </button>

        {betError && !busy && (
          <p className="slot__error">
            {betError}
            {betError === INSUFFICIENT && (
              <button
                type="button"
                className="slot__deposit"
                onClick={() => openPanel('deposit')}
              >
                Deposit
              </button>
            )}
          </p>
        )}
        {error && (
          <p className="slot__error">
            {error}
            {needsFunds && (
              <button
                type="button"
                className="slot__deposit"
                onClick={() => openPanel('deposit')}
              >
                Deposit
              </button>
            )}
          </p>
        )}

        {result && result.winningLines.length > 0 && (
          <ul className="slot__lines">
            {result.winningLines.map((line) => (
              <li className="slot__line" key={line.lineIndex}>
                <span className="slot__line-name">
                  <span
                    className="slot__swatch"
                    style={{ background: NEON[line.lineIndex % NEON.length] }}
                  />
                  {SLOTS_PAYLINE_NAMES[line.lineIndex]} · {line.count}× {SYMBOL_LABEL[line.symbol]}
                </span>
                <span className="slot__line-pay">
                  +{formatDecimalString(line.payout, 2)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="slot__paytable">
          <div className="slot__paytable-grid">
            <span className="slot__paytable-head">{t('gameUi.slotsSymbol')}</span>
            <span className="slot__paytable-head slot__paytable-val">3</span>
            <span className="slot__paytable-head slot__paytable-val">4</span>
            <span className="slot__paytable-head slot__paytable-val">5</span>
            {SLOTS_SYMBOLS.map((symbol) => (
              <span key={symbol} style={{ display: 'contents' }}>
                <span className="slot__paytable-sym">
                  <span
                    className="slot__swatch"
                    style={{ background: SYMBOL_COLOURS[symbol].body }}
                  />
                  {SYMBOL_LABEL[symbol]}
                </span>
                <span className="slot__paytable-val">{SLOTS_PAYTABLE[symbol][3]}</span>
                <span className="slot__paytable-val">{SLOTS_PAYTABLE[symbol][4]}</span>
                <span className="slot__paytable-val">{SLOTS_PAYTABLE[symbol][5]}</span>
              </span>
            ))}
          </div>
          <p className="slot__foot" style={{ marginTop: 10 }}>
            Awards are multiples of the line stake; the bet is split across all 5
            lines. Wins pay left to right from reel 1, and WILD substitutes for
            every symbol. Every spin is resolved and settled on the server.
          </p>
        </div>
      </div>
    </div>
  );
}
