'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  BEAVER_DAM_FLOOR_THRESHOLDS,
  BEAVER_DAM_GRID_MULTIPLIERS,
  BEAVER_DAM_MAX_SIZE,
  BEAVER_DAM_START_SIZE,
  decodeCell,
  type BeaverDamRound,
  type CellPos,
} from '@major/shared/beaver-dam';
import { BET_LIMITS } from '@major/shared/constants';

import { GameHistoryBar } from '@/components/games/GameHistoryBar';
import { GameRules } from '@/components/games/GameRules';
import { SoundToggle } from '@/components/games/SoundToggle';
import { BeaverArt, CellArt } from '@/components/games/beaverDam/art';
import { cascade, tilesFromBoard, type Tile } from '@/components/games/beaverDam/board';
import { CSS, STYLE_ID } from '@/components/games/beaverDam/styles';
import { VerifyRoundModal, type VerifiableRound } from '@/components/games/beaverDam/VerifyRoundModal';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { PanelInput, PrimaryButton, SecondaryButton, Tabs } from '@/components/ui/PanelControls';
import { gameErrorKey, useGameRound } from '@/hooks/useGameRound';
import {
  clampDecimal,
  compareDecimal,
  divideDecimal,
  formatDecimalString,
  isDecimalString,
  multiplyDecimal,
  sanitizeDecimalInput,
  toFixedDecimal,
  toUnits,
} from '@/lib/decimal';
import { sfx } from '@/lib/sound';
import { useInjectedStyles } from '@/lib/useInjectedStyles';

// The round is decided on the server before a frame is drawn: this component
// receives the whole script (every spin, cascade, beaver path and board) and
// only plays it out. Money moves only through the server's GAME_RESULT; the
// header balance is held at "stake taken" until the animation lands.

const GAME = 'BEAVER_DAM' as const;
const RULES = ['beaverDam.rules.r1', 'beaverDam.rules.r2', 'beaverDam.rules.r3', 'beaverDam.rules.r4', 'beaverDam.rules.r5', 'beaverDam.rules.r6'];
const TURBO_KEY = 'major.beaverDam.turbo';

// Base timings (ms) at normal speed; turbo multiplies them by TURBO.
const T = { clear: 180, drop: 460, hot: 260, step: 150, plank: 260, grow: 700, banner: 1300, win: 900 };
const TURBO = 0.3;

type Mode = 'manual' | 'auto';
interface Beaver { colour: number; r: number; c: number }
interface Overlay { kind: 'free' | 'more' | 'floor' | 'win' | 'max'; title: string; sub?: string; amount?: string }
interface Pending { key: string; payload: Record<string, unknown>; stake: string }
interface Auto { left: number; profit: bigint | null; loss: bigint | null; net: bigint }

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const gridMultiplier = (size: number) => BEAVER_DAM_GRID_MULTIPLIERS[size] ?? 1;

function nextThreshold(size: number): number | null {
  if (size >= BEAVER_DAM_MAX_SIZE) return null;
  return BEAVER_DAM_FLOOR_THRESHOLDS[size - BEAVER_DAM_START_SIZE] ?? null;
}

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `bd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function parseLimit(raw: string): bigint | null {
  const v = raw.trim();
  if (!v || !isDecimalString(v) || compareDecimal(v, '0') <= 0) return null;
  return toUnits(v);
}

export default function BeaverDam() {
  useInjectedStyles(STYLE_ID, CSS);
  const { t } = useLanguage();
  const { balance, socket, send, historyFor, setFairnessOpen } = useGameSocket();
  const currency = balance.currency || 'USD';

  // ── controls ──────────────────────────────────────────────────────────
  const [mode, setMode] = useState<Mode>('manual');
  const [amount, setAmount] = useState('1.00');
  const [autoCount, setAutoCount] = useState('10');
  const [stopProfit, setStopProfit] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [turbo, setTurbo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [lastRound, setLastRound] = useState<VerifiableRound | null>(null);
  const [autoLeft, setAutoLeft] = useState<number | null>(null);

  useEffect(() => {
    try {
      setTurbo(window.localStorage.getItem(TURBO_KEY) === '1');
    } catch {
      /* storage unavailable: default off */
    }
  }, []);

  // ── board view ────────────────────────────────────────────────────────
  const [size, setSize] = useState(BEAVER_DAM_START_SIZE);
  const [tiles, setTiles] = useState<Tile[]>(() =>
    tilesFromBoard(Array.from({ length: BEAVER_DAM_START_SIZE }, () => '.'.repeat(BEAVER_DAM_START_SIZE)))
  );
  const [hot, setHot] = useState<Set<number>>(new Set());
  const [beavers, setBeavers] = useState<Beaver[]>([]);
  const [meter, setMeter] = useState(0);
  const [free, setFree] = useState<{ n: number; total: number } | null>(null);
  const [roundWin, setRoundWin] = useState(0);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [boardPx, setBoardPx] = useState(480);

  const boardRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef(tiles);
  tilesRef.current = tiles;
  const speedRef = useRef(1);
  const runRef = useRef(0);
  const pendingRef = useRef<Pending | null>(null);
  const autoRef = useRef<Auto | null>(null);
  const amountRef = useRef(amount);
  amountRef.current = amount;

  useEffect(() => {
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    speedRef.current = still ? 0.15 : turbo ? TURBO : 1;
  }, [turbo]);

  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => setBoardPx(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => {
    runRef.current += 1; // cancel any running animation on unmount
  }, []);

  const cell = boardPx / size;

  // ── autoplay ──────────────────────────────────────────────────────────
  const stopAuto = useCallback(() => {
    autoRef.current = null;
    setAutoLeft(null);
  }, []);

  const placeBetRef = useRef<() => void>(() => {});

  const { busy, bet, settle } = useGameRound<BeaverDamRound>(GAME, {
    autoSettle: false,
    onResult: ({ result, raw, payout }) => {
      const pending = pendingRef.current;
      // Only the round this page asked for: a replay of an older key, or a
      // round from another tab, is not ours to animate.
      if (!pending || raw.idempotencyKey !== pending.key || !result) return;
      pendingRef.current = null;
      setLastRound({
        hashedServerSeed: String(raw.hashedServerSeed ?? ''),
        clientSeed: String(raw.clientSeed ?? ''),
        nonce: Number(raw.nonce ?? 0),
        multiplier: Number(raw.multiplier ?? 0),
      });
      void play(result, pending.stake, payout ?? '0');
    },
    onError: (err) => {
      pendingRef.current = null;
      stopAuto();
      setError(t(gameErrorKey(err.code)));
    },
  });

  const placeBet = useCallback(() => {
    if (pendingRef.current) return;
    const stake = amountRef.current;
    setError(null);
    if (!isDecimalString(stake) || compareDecimal(stake, BET_LIMITS.min) < 0 || compareDecimal(stake, BET_LIMITS.max) > 0) {
      stopAuto();
      setError(t('gameUi.errorLimit'));
      return;
    }
    if (balance.balance && isDecimalString(balance.balance) && compareDecimal(balance.balance, stake) < 0) {
      stopAuto();
      setError(t('gameUi.errorFunds'));
      return;
    }
    const key = newKey();
    const payload = { amount: stake, currency, idempotencyKey: key };
    pendingRef.current = { key, payload, stake };
    setOverlay(null);
    sfx('bet');
    bet('BET', payload);
  }, [balance.balance, bet, currency, stopAuto, t]);
  placeBetRef.current = placeBet;

  // A bet whose answer was lost to a dropped connection is sent again with
  // the same key when the socket comes back: the server replays the settled
  // round (or settles it, if it never arrived) — never a second bet.
  const prevStatus = useRef(socket.status);
  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = socket.status;
    if (socket.status !== 'open') {
      if (autoRef.current) stopAuto();
      return;
    }
    if (was !== 'open' && pendingRef.current) {
      const { payload } = pendingRef.current;
      const timer = setTimeout(() => {
        if (pendingRef.current?.payload === payload) send('BET', GAME, payload);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [socket.status, send, stopAuto]);

  const afterRound = useCallback(
    (stake: string, payout: string) => {
      const auto = autoRef.current;
      if (!auto) return;
      auto.net += toUnits(payout) - toUnits(stake);
      auto.left -= 1;
      setAutoLeft(auto.left);
      const hitProfit = auto.profit !== null && auto.net >= auto.profit;
      const hitLoss = auto.loss !== null && -auto.net >= auto.loss;
      if (auto.left <= 0 || hitProfit || hitLoss) {
        stopAuto();
        return;
      }
      setTimeout(() => {
        if (autoRef.current) placeBetRef.current();
      }, 200 * speedRef.current);
    },
    [stopAuto]
  );

  const startAuto = () => {
    const count = Math.floor(Number(autoCount));
    if (!Number.isFinite(count) || count < 1) {
      setError(t('beaverDam.autoCountError'));
      return;
    }
    autoRef.current = {
      left: Math.min(count, 1000),
      profit: parseLimit(stopProfit),
      loss: parseLimit(stopLoss),
      net: 0n,
    };
    setAutoLeft(autoRef.current.left);
    placeBet();
  };

  // ── the animation ─────────────────────────────────────────────────────
  const play = async (round: BeaverDamRound, stake: string, payout: string) => {
    const run = ++runRef.current;
    const live = () => runRef.current === run;
    const wait = (ms: number) => sleep(ms * speedRef.current);
    let running = 0;
    let awarded = 0;
    let freeIndex = 0;

    setRoundWin(0);
    setMeter(0);
    setFree(null);

    for (const spin of round.spins) {
      if (!live()) return;
      if (spin.kind === 'free') {
        freeIndex += 1;
        setFree({ n: freeIndex, total: awarded });
      }
      setBeavers([]);
      setHot(new Set());
      setTiles([]);
      await wait(T.clear);
      if (!live()) return;
      setSize(spin.size);
      setTiles(tilesFromBoard(spin.initialBoard));
      sfx('land');
      await wait(T.drop);

      for (const step of spin.steps) {
        if (!live()) return;
        const collected: CellPos[] = step.collections.flatMap((col) => col.cells);
        const current = tilesRef.current;
        const ids = new Set(
          current.filter((tile) => collected.some(([r, c]) => tile.r === r && tile.c === c)).map((tile) => tile.id)
        );
        setHot(ids);
        sfx('gem');
        await wait(T.hot);

        // Each colour's beaver walks its own groups; all four walk at once.
        const walks = new Map<number, CellPos[]>();
        for (const col of step.collections) walks.set(col.colour, [...(walks.get(col.colour) ?? []), ...col.path]);
        const paths = [...walks.entries()];
        const longest = Math.max(...paths.map(([, p]) => p.length));
        for (let i = 0; i < longest; i += 1) {
          if (!live()) return;
          setBeavers(paths.map(([colour, p]) => {
            const [r, c] = p[Math.min(i, p.length - 1)];
            return { colour, r, c };
          }));
          const eat = paths.filter(([, p]) => i < p.length).map(([, p]) => p[i]);
          setTiles((prev) => prev.filter((tile) => !eat.some(([r, c]) => tile.r === r && tile.c === c)));
          if (i % 2 === 0) sfx('step');
          await wait(T.step);
        }
        setBeavers([]);
        setHot(new Set());

        if (step.planks.length) {
          const plankIds = new Set(
            tilesRef.current.filter((tile) => step.planks.some(([r, c]) => tile.r === r && tile.c === c)).map((tile) => tile.id)
          );
          setHot(plankIds);
          sfx('explode');
          await wait(T.plank);
          setTiles((prev) => prev.filter((tile) => !plankIds.has(tile.id)));
          setHot(new Set());
        }
        setMeter(step.meter);
        running += step.win;
        setRoundWin(running);

        if (!step.board) break; // the max-win cap ended the round on this step

        if (step.grewTo) {
          setSize(step.grewTo);
          setOverlay({ kind: 'floor', title: t('beaverDam.floorBroken', { size: step.grewTo }) });
          sfx('reveal');
          await wait(T.grow);
          setOverlay(null);
        }
        if (!live()) return;
        setTiles(cascade(tilesRef.current, [...collected, ...step.planks], step.board).tiles);
        sfx('land');
        await wait(T.drop);
      }

      if (spin.awarded > 0 && !round.maxWin) {
        awarded += spin.awarded;
        setOverlay({
          kind: spin.kind === 'base' ? 'free' : 'more',
          title: spin.kind === 'base' ? t('beaverDam.freeSpinsWon', { count: spin.awarded }) : t('beaverDam.freeSpinsMore', { count: spin.awarded }),
          sub: t('beaverDam.gridKept', { size: spin.size }),
        });
        sfx('reveal');
        await wait(T.banner);
        if (!live()) return;
        setOverlay(null);
        if (spin.kind === 'free') setFree((f) => (f ? { ...f, total: awarded } : f));
      }
    }
    if (!live()) return;

    const won = compareDecimal(payout, '0') > 0;
    const amountText = `${formatDecimalString(payout, 2)} ${currency}`;
    if (round.maxWin) {
      setOverlay({ kind: 'max', title: t('beaverDam.maxWin'), amount: amountText });
      sfx('bigWin');
    } else if (won) {
      setOverlay({ kind: 'win', title: t('beaverDam.totalWin'), sub: `${round.multiplier.toFixed(2)}×`, amount: amountText });
      sfx(round.multiplier >= 20 ? 'bigWin' : 'win');
    }
    setRoundWin(round.multiplier);
    setFree(null);
    // The header balance is released only now that the round has played out.
    settle();
    afterRound(stake, payout);
    if (won) {
      await wait(T.win);
      if (live() && !pendingRef.current) setOverlay((o) => (o && (o.kind === 'win' || o.kind === 'max') ? o : null));
    }
  };

  // ── render ────────────────────────────────────────────────────────────
  const threshold = nextThreshold(size);
  const meterBase = size > BEAVER_DAM_START_SIZE ? BEAVER_DAM_FLOOR_THRESHOLDS[size - BEAVER_DAM_START_SIZE - 1] : 0;
  const meterPct = threshold === null ? 100 : Math.max(0, Math.min(100, ((meter - meterBase) / (threshold - meterBase)) * 100));
  const stakeShown = isDecimalString(amount) ? Number(amount) : 0;
  const winShown = roundWin * stakeShown;
  const autoRunning = autoLeft !== null;
  const locked = busy || autoRunning;

  const onAmount = (raw: string) => setAmount(sanitizeDecimalInput(raw, 2));
  const fixAmount = () => {
    if (!isDecimalString(amount)) return setAmount(BET_LIMITS.min);
    setAmount(toFixedDecimal(clampDecimal(amount, BET_LIMITS.min, BET_LIMITS.max), 2));
  };
  const halve = () => setAmount(toFixedDecimal(clampDecimal(divideDecimal(isDecimalString(amount) ? amount : BET_LIMITS.min, 2n), BET_LIMITS.min, BET_LIMITS.max), 2));
  const doubleIt = () => setAmount(toFixedDecimal(clampDecimal(multiplyDecimal(isDecimalString(amount) ? amount : BET_LIMITS.min, 2n), BET_LIMITS.min, BET_LIMITS.max), 2));

  const toggleTurbo = () => {
    setTurbo((v) => {
      try {
        window.localStorage.setItem(TURBO_KEY, v ? '0' : '1');
      } catch {
        /* ignore */
      }
      return !v;
    });
  };

  return (
    <section className="bd" aria-label={t('games.beaver-dam.name')}>
      <div className="bd__head">
        <h1 className="bd__title">{t('games.beaver-dam.name')}</h1>
        <div className="bd__head-tools">
          <SecondaryButton variant="beaver" onClick={() => setVerifyOpen(true)}>
            {t('beaverDam.verify')}
          </SecondaryButton>
          <GameRules lines={RULES} />
          <SoundToggle />
        </div>
      </div>

      <GameHistoryBar
        entries={historyFor(GAME)}
        onSelect={() => setVerifyOpen(true)}
        label={t('session.recent')}
        emptyMessage={t('beaverDam.noRounds')}
      />

      {socket.status !== 'open' && (
        <p className="bd__banner" role="status">
          {t('beaverDam.connection', { status: socket.status })}
        </p>
      )}

      <div className="bd__layout">
        <div className="bd__panel">
          <Tabs<Mode>
            variant="beaver"
            label={t('beaverDam.modeLabel')}
            value={mode}
            onChange={setMode}
            disabled={locked}
            options={[
              { value: 'manual', label: t('beaverDam.manual') },
              { value: 'auto', label: t('beaverDam.auto') },
            ]}
          />

          <PanelInput
            variant="beaver"
            id="bd-amount"
            label={t('beaverDam.bet')}
            hint={currency}
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            disabled={locked}
            onChange={(e) => onAmount(e.target.value)}
            onBlur={fixAmount}
            addon={
              <>
                <SecondaryButton variant="beaver" disabled={locked} onClick={halve} aria-label={t('beaverDam.halfLabel')}>
                  ½
                </SecondaryButton>
                <SecondaryButton variant="beaver" disabled={locked} onClick={doubleIt} aria-label={t('beaverDam.doubleLabel')}>
                  2×
                </SecondaryButton>
              </>
            }
          />

          {mode === 'auto' && (
            <>
              <PanelInput
                variant="beaver"
                id="bd-auto-count"
                label={t('beaverDam.autoCount')}
                inputMode="numeric"
                value={autoCount}
                disabled={autoRunning}
                onChange={(e) => setAutoCount(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
              <PanelInput
                variant="beaver"
                id="bd-stop-profit"
                label={t('beaverDam.stopProfit')}
                hint={currency}
                inputMode="decimal"
                placeholder="0.00"
                value={stopProfit}
                disabled={autoRunning}
                onChange={(e) => setStopProfit(sanitizeDecimalInput(e.target.value, 2))}
              />
              <PanelInput
                variant="beaver"
                id="bd-stop-loss"
                label={t('beaverDam.stopLoss')}
                hint={currency}
                inputMode="decimal"
                placeholder="0.00"
                value={stopLoss}
                disabled={autoRunning}
                onChange={(e) => setStopLoss(sanitizeDecimalInput(e.target.value, 2))}
              />
            </>
          )}

          <div className="bd__check">
            <span id="bd-turbo-label">{t('beaverDam.turbo')}</span>
            <button
              type="button"
              className="bd__switch"
              role="switch"
              aria-checked={turbo}
              aria-labelledby="bd-turbo-label"
              onClick={toggleTurbo}
            />
          </div>

          {mode === 'manual' ? (
            <PrimaryButton variant="beaver" disabled={busy || socket.status !== 'open'} onClick={placeBet}>
              {busy ? t('beaverDam.spinning') : t('beaverDam.spin')}
            </PrimaryButton>
          ) : autoRunning ? (
            <PrimaryButton variant="beaver" onClick={stopAuto}>
              {t('beaverDam.stopAuto', { left: autoLeft ?? 0 })}
            </PrimaryButton>
          ) : (
            <PrimaryButton variant="beaver" disabled={busy || socket.status !== 'open'} onClick={startAuto}>
              {t('beaverDam.startAuto')}
            </PrimaryButton>
          )}

          {error && (
            <p className="bd__error" role="alert">
              {error}
            </p>
          )}
          <p className="bd__note">{t('beaverDam.limits', { min: BET_LIMITS.min, max: BET_LIMITS.max })}</p>
        </div>

        <div className="bd__stage">
          <div className="bd__hud">
            <span className="bd__chip">
              {t('beaverDam.grid')} <b>{size}×{size}</b>
            </span>
            {free && (
              <span className="bd__chip bd__chip--free">
                {t('beaverDam.freeSpin')} <b>{free.n}/{free.total}</b>
              </span>
            )}
            {free && (
              <span className="bd__chip bd__chip--mult">
                <b>×{gridMultiplier(size)}</b>
              </span>
            )}
            <span className={`bd__win${roundWin > 0 ? ' bd__win--on' : ''}`} aria-live="polite">
              {winShown.toFixed(2)} {currency}
            </span>
          </div>

          <div className="bd__board-wrap">
            <div className="bd__board" ref={boardRef}>
              <AnimatePresence>
                {tiles.map((tile) => {
                  const kind = decodeCell(tile.code).kind;
                  return (
                    <motion.div
                      key={tile.id}
                      className="bd__tile"
                      initial={{ x: tile.c * cell, y: (tile.r - tile.drop) * cell, width: cell, height: cell, opacity: tile.drop ? 0.2 : 1 }}
                      animate={{ x: tile.c * cell, y: tile.r * cell, width: cell, height: cell, opacity: 1, scale: hot.has(tile.id) ? 1.08 : 1 }}
                      exit={{ scale: 0.2, opacity: 0, transition: { duration: 0.16 * speedRef.current } }}
                      transition={{ duration: 0.34 * speedRef.current, ease: 'easeOut' }}
                    >
                      <div className={`bd__tile-face${kind === 'blank' ? ' bd__tile-face--blank' : ''}${hot.has(tile.id) ? ' bd__tile-face--hot' : ''}`}>
                        <CellArt code={tile.code} />
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
              {beavers.map((b) => (
                <motion.div
                  key={b.colour}
                  className="bd__beaver"
                  initial={false}
                  animate={{ x: b.c * cell - cell * 0.1, y: b.r * cell - cell * 0.2, width: cell * 1.2, height: cell * 1.2 }}
                  transition={{ duration: (T.step / 1000) * speedRef.current, ease: 'linear' }}
                >
                  <BeaverArt colour={b.colour} />
                </motion.div>
              ))}
              {overlay && (
                <div className="bd__overlay">
                  <div className={`bd__overlay-card${overlay.kind === 'max' || overlay.kind === 'floor' ? ' bd__overlay-card--gold' : ''}`}>
                    {overlay.title}
                    {overlay.sub && <small>{overlay.sub}</small>}
                    {overlay.amount && <span className="bd__amount">{overlay.amount}</span>}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bd__meter">
            <span>{t('beaverDam.planks')}</span>
            <div className="bd__meter-bar" aria-hidden="true">
              <div className="bd__meter-fill" style={{ width: `${meterPct}%` }} />
            </div>
            <span>{threshold === null ? t('beaverDam.gridMax') : `${meter}/${threshold}`}</span>
          </div>
        </div>
      </div>

      <VerifyRoundModal
        open={verifyOpen}
        round={lastRound}
        onClose={() => setVerifyOpen(false)}
        onOpenFairness={() => {
          setVerifyOpen(false);
          setFairnessOpen(true);
        }}
      />
    </section>
  );
}
