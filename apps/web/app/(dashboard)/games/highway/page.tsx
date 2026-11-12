'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { HIGHWAY } from '@major/shared/constants';

import { BetControls } from '@/components/games/BetControls';
import { GameShell } from '@/components/games/GameShell';
import { RoundResult } from '@/components/games/RoundResult';
import { useGameSocket } from '@/components/providers/GameSocketProvider';
import { useLanguage } from '@/components/providers/LanguageProvider';
import { gameErrorKey, useGameRound } from '@/hooks/useGameRound';
import { palmTopSprite, rocketSprite, sportsCarSprite, vanSprite } from '@/lib/art/illustrations';
import { makeSprite, type Sprite } from '@/lib/art/sprite';
import { sfx } from '@/lib/sound';
import { useCanvasRenderer, type CanvasFrame } from '@/lib/useCanvasRenderer';

const LANES = 6;
const RULES = ['rules_ui.highway1', 'rules_ui.highway2', 'rules_ui.highway3'];
const SWIPE_PX = 24;
const OBSTACLE_GAP_S = 0.7;
const AIMED_TRAFFIC = 0.35;
const ROCKET_MS = 240;
const ROCKET_WARN_S = 0.6;
const ROCKET_FIRST_S = 2.5;
const ROCKET_GAP_MIN_S = 2.2;
const ROCKET_GAP_MAX_S = 4.5;

// Fractions of the canvas height per second. The road outruns the traffic, so
// cars look overtaken rather than reversing towards the player.
const ROAD_SPEED = 1.15;
const TRAFFIC_SPEED = 0.7;
const ROCKET_SPEED = 1.9;
const CAR_Y = 0.82;
// Hit boxes run a little small, so a near miss stays a miss.
const HIT_LANES = 0.6;
const HIT_LENGTHS = 0.82;
const DASHES = 10;
const KERBS = 14;
const PALMS = 3;

const PLAYER = makeSprite(sportsCarSprite('#e23b3b'), 200, 400);
const ROCKET = makeSprite(rocketSprite(), 200, 400);
const PALM = makeSprite(palmTopSprite(), 200, 200);
const TRAFFIC = [
  makeSprite(sportsCarSprite('#3b7cff'), 200, 400),
  makeSprite(sportsCarSprite('#d4a017'), 200, 400),
  makeSprite(sportsCarSprite('#22a06b'), 200, 400),
  makeSprite(vanSprite('#8a8f9c'), 200, 400),
  makeSprite(vanSprite('#d7dae2'), 200, 400),
];

interface Obstacle {
  lane: number;
  y: number;
  kind: 'rocket' | 'car';
  sprite: Sprite;
  // Seconds a rocket keeps tracking the car before it launches.
  warn: number;
}

interface Outcome {
  id: string;
  win: boolean;
  payout: string | null;
  multiplier: number;
  stake: string;
}

export default function HighwayPage() {
  const { t } = useLanguage();
  const { balance, send, socket } = useGameSocket();

  const [amount, setAmount] = useState('1.00');
  const [stake, setStake] = useState('1.00');
  const [running, setRunning] = useState(false);
  const [multiplier, setMultiplier] = useState(1);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startedAtRef = useRef<number | null>(null);
  const laneRef = useRef(2);
  const carXRef = useRef(2);
  const obstaclesRef = useRef<Obstacle[]>([]);
  const nextObstacleRef = useRef(0);
  const nextRocketRef = useRef(ROCKET_FIRST_S);
  const scrollRef = useRef(0);
  const hitAtRef = useRef<number | null>(null);
  const smashedRef = useRef(false);
  const runningRef = useRef(false);
  runningRef.current = running;
  const sendRef = useRef(send);
  sendRef.current = send;

  const { busy, begin, settle, bet } = useGameRound('HIGHWAY', {
    on: {
      BET_ACCEPTED: (data) => {
        startedAtRef.current = performance.now() - Number(data.elapsedMs ?? 0);
        hitAtRef.current = null;
        smashedRef.current = false;
        obstaclesRef.current = [];
        nextRocketRef.current = ROCKET_FIRST_S;
        setOutcome(null);
        setMultiplier(1);
        setRunning(true);
        setError(null);
        if (typeof data.amount === 'string') {
          setAmount(data.amount);
          setStake(data.amount);
        }
        settle();
      },
    },
    onResult: ({ win, payout, raw }) => {
      startedAtRef.current = null;
      setRunning(false);
      if (!win && !smashedRef.current) {
        // The rocket that ends the run comes straight down the car's lane.
        hitAtRef.current = performance.now();
        sfx('explode');
      }
      const paid = typeof raw.multiplier === 'number' ? raw.multiplier : 0;
      if (win) setMultiplier(paid);
      setOutcome({ id: String(raw.sessionId ?? Date.now()), win, payout, multiplier: paid, stake });
    },
    onError: ({ code }) => setError(t(gameErrorKey(code))),
  });

  useEffect(() => {
    if (socket.isOpen) send('RESUME', 'HIGHWAY');
  }, [socket.isOpen, send]);

  const steer = useCallback((step: -1 | 1) => {
    if (smashedRef.current) return;
    laneRef.current = Math.min(LANES - 1, Math.max(0, laneRef.current + step));
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') steer(-1);
      if (event.key === 'ArrowRight') steer(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steer]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height, delta }: CanvasFrame) => {
        const dt = Math.min(delta, 50) / 1000;
        const now = performance.now();
        const started = startedAtRef.current;
        const live = runningRef.current && started !== null && !smashedRef.current;
        if (live) {
          setMultiplier(Math.exp((HIGHWAY.growthRatePerSec * (now - started)) / 1000));
          scrollRef.current = (scrollRef.current + dt * ROAD_SPEED) % 1;
          nextObstacleRef.current -= dt;
          if (nextObstacleRef.current <= 0) {
            nextObstacleRef.current = OBSTACLE_GAP_S;
            obstaclesRef.current.push({
              lane: Math.random() < AIMED_TRAFFIC ? laneRef.current : Math.floor(Math.random() * LANES),
              y: -0.15,
              kind: 'car',
              sprite: TRAFFIC[Math.floor(Math.random() * TRAFFIC.length)],
              warn: 0,
            });
          }
          nextRocketRef.current -= dt;
          if (nextRocketRef.current <= 0) {
            nextRocketRef.current = ROCKET_GAP_MIN_S + Math.random() * (ROCKET_GAP_MAX_S - ROCKET_GAP_MIN_S);
            obstaclesRef.current.push({
              lane: laneRef.current,
              y: -0.15,
              kind: 'rocket',
              sprite: ROCKET,
              warn: ROCKET_WARN_S,
            });
          }
          for (const o of obstaclesRef.current) {
            if (o.warn > 0) {
              o.warn -= dt;
              o.lane = laneRef.current;
            } else {
              o.y += dt * (o.kind === 'rocket' ? ROCKET_SPEED : TRAFFIC_SPEED);
            }
          }
          obstaclesRef.current = obstaclesRef.current.filter((o) => o.y < 1.2);
        }

        const shoulder = Math.max(22, Math.round(width * 0.07));
        const laneW = (width - shoulder * 2) / LANES;
        drawRoad(ctx, width, height, shoulder, laneW, scrollRef.current);

        const carH = Math.min(laneW * 1.5, 84);
        for (const o of obstaclesRef.current) {
          if (o.warn > 0) {
            ctx.fillStyle = Math.floor(o.warn * 12) % 2 ? 'rgba(239, 68, 68, .34)' : 'rgba(239, 68, 68, .14)';
            ctx.fillRect(shoulder + o.lane * laneW, 0, laneW, height);
          } else {
            drawSprite(ctx, o.sprite, shoulder + (o.lane + 0.5) * laneW, o.y * height, carH);
          }
        }

        carXRef.current += (laneRef.current - carXRef.current) * Math.min(1, dt * 14);
        const carX = shoulder + (carXRef.current + 0.5) * laneW;
        const carY = height * CAR_Y;

        if (live) {
          const smashed = obstaclesRef.current.some(
            (o) =>
              o.warn <= 0 &&
              Math.abs(o.lane - carXRef.current) < HIT_LANES &&
              Math.abs(o.y * height - carY) < carH * HIT_LENGTHS
          );
          if (smashed) {
            smashedRef.current = true;
            // Already past the fly-in, so the explosion plays on this frame.
            hitAtRef.current = now - ROCKET_MS;
            sfx('explode');
            sendRef.current('COLLIDE', 'HIGHWAY');
          }
        }

        const hitAt = hitAtRef.current;
        const hit = hitAt === null ? null : Math.min(1, (now - hitAt) / ROCKET_MS);
        if (hit === null || hit < 1) drawSprite(ctx, PLAYER, carX, carY, carH);
        if (hit !== null) {
          if (hit < 1) {
            drawSprite(ctx, ROCKET, carX, carY * hit, carH);
          } else if (now - hitAt! < ROCKET_MS * 3) {
            for (const [r, colour] of [[0.62, '#e23b3b'], [0.42, '#ffb020'], [0.2, '#fff1b8']] as const) {
              ctx.fillStyle = colour;
              ctx.beginPath();
              ctx.arc(carX, carY, carH * r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      },
    []
  );

  const canvasRef = useCanvasRenderer(draw);
  const swipeRef = useRef<number | null>(null);
  const cashValue = (Number(amount) * multiplier).toFixed(2);

  return (
    <GameShell
      gameType="HIGHWAY"
      title={t('games.highway.name')}
      subtitle={t('games.highway.subtitle')}
      rules={RULES}
      stage={
        <>
          <div style={{ position: 'relative' }}>
            <canvas
              ref={canvasRef}
              style={{ display: 'block', width: '100%', height: 420, borderRadius: 12, touchAction: 'none' }}
              role="img"
              aria-label={t('games.highway.name')}
              onPointerDown={(event) => {
                swipeRef.current = event.clientX;
              }}
              onPointerMove={(event) => {
                if (swipeRef.current === null) return;
                const dx = event.clientX - swipeRef.current;
                if (Math.abs(dx) >= SWIPE_PX) {
                  steer(dx < 0 ? -1 : 1);
                  swipeRef.current = event.clientX;
                }
              }}
              onPointerUp={() => {
                swipeRef.current = null;
              }}
            />
            <b
              style={{
                position: 'absolute',
                top: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '4px 14px',
                background: 'rgba(8, 9, 12, .62)',
                borderRadius: 12,
                fontFamily: 'var(--mj-num)',
                fontSize: 34,
                color: outcome && !outcome.win ? '#ef4444' : '#fff',
              }}
            >
              {multiplier.toFixed(2)}×
            </b>
          </div>
          <div className="opt__row" style={{ marginTop: 8 }}>
            <button type="button" className="opt__chip" onClick={() => steer(-1)}>
              ← {t('highway.left')}
            </button>
            <button type="button" className="opt__chip" onClick={() => steer(1)}>
              {t('highway.right')} →
            </button>
          </div>
          <p className="readout__note" style={{ textAlign: 'center', marginTop: 8 }}>
            {t('highway.note')}
          </p>
          {outcome && (
            <RoundResult
              key={outcome.id}
              win={outcome.win}
              payout={outcome.payout}
              stake={outcome.stake}
              currency={balance.currency}
              multiplier={outcome.win ? outcome.multiplier : null}
            />
          )}
        </>
      }
      panel={
        <>
          {error && (
            <p className="game__banner" role="alert">
              {error}
            </p>
          )}
          <BetControls
            amount={amount}
            onAmountChange={setAmount}
            balance={balance.balance}
            currency={balance.currency}
            canCashout={running}
            cashoutAmount={running ? cashValue : null}
            cashoutMultiplier={running ? multiplier : null}
            onBet={() => {
              setError(null);
              setStake(amount);
              bet('BET', { amount, currency: balance.currency });
            }}
            onCashout={() => {
              if (smashedRef.current) return;
              begin();
              send('CASHOUT', 'HIGHWAY');
            }}
            busy={busy}
            betLabel={t('game.startRound')}
          />
        </>
      }
    />
  );
}

function drawRoad(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  shoulder: number,
  laneW: number,
  scroll: number
) {
  ctx.fillStyle = '#0d1f1a';
  ctx.fillRect(0, 0, width, height);

  // Scroll runs 0–1 per screen height, so everything repeating along the road
  // moves together and wraps by a whole number of its own spacings.
  const spaced = (count: number, draw: (y: number, gap: number) => void) => {
    const gap = height / count;
    const offset = ((scroll * count) % 1) * gap;
    for (let i = -1; i <= count; i += 1) draw(i * gap + offset, gap);
  };

  ctx.fillStyle = '#10261f';
  spaced(4, (y, gap) => {
    ctx.fillRect(0, y, shoulder, gap / 2);
    ctx.fillRect(width - shoulder, y, shoulder, gap / 2);
  });

  ctx.fillStyle = '#23252d';
  ctx.fillRect(shoulder, 0, width - shoulder * 2, height);
  ctx.fillStyle = '#1e2027';
  for (let l = 0; l < LANES; l += 1) {
    const left = shoulder + l * laneW;
    ctx.fillRect(left + laneW * 0.16, 0, laneW * 0.14, height);
    ctx.fillRect(left + laneW * 0.7, 0, laneW * 0.14, height);
  }

  // Red and white kerbs along both edges.
  spaced(KERBS, (y, gap) => {
    ctx.fillStyle = '#d8dbe2';
    ctx.fillRect(shoulder - 6, y, 6, gap / 2);
    ctx.fillRect(width - shoulder, y, 6, gap / 2);
    ctx.fillStyle = '#c62828';
    ctx.fillRect(shoulder - 6, y + gap / 2, 6, gap / 2);
    ctx.fillRect(width - shoulder, y + gap / 2, 6, gap / 2);
  });

  ctx.fillStyle = 'rgba(255, 255, 255, .55)';
  for (let l = 1; l < LANES; l += 1) {
    const x = shoulder + l * laneW - 1.5;
    spaced(DASHES, (y, gap) => {
      ctx.beginPath();
      ctx.roundRect(x, y, 3, gap / 2, 1.5);
      ctx.fill();
    });
  }

  const palm = PALM.canvas;
  if (palm) {
    const size = shoulder * 1.5;
    spaced(PALMS, (y, gap) => {
      ctx.drawImage(palm, shoulder / 2 - size / 2 - 3, y + gap * 0.2, size, size);
      ctx.drawImage(palm, width - shoulder / 2 - size / 2 + 3, y + gap * 0.7, size, size);
    });
  }
}

// Nose up, centred on (x, y), with a flat shadow under it. Sprites are 1:2.
function drawSprite(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number, height: number) {
  const width = height / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, .22)';
  ctx.beginPath();
  ctx.roundRect(x - width * 0.36 + 2, y - height * 0.44 + 4, width * 0.72, height * 0.88, width * 0.3);
  ctx.fill();
  if (sprite.canvas) ctx.drawImage(sprite.canvas, x - width / 2, y - height / 2, width, height);
}
