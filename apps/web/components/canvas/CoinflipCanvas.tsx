'use client';

import { useEffect, useMemo, useRef } from 'react';

import {
  useCanvasRenderer,
  usePrefersReducedMotion,
  type CanvasFrame,
} from '@/lib/useCanvasRenderer';
import { sfx } from '@/lib/sound';

import { CITY, drawCity, drawCracks } from './city';
import { FONT, GOLD, GOLD_DEEP, GOLD_SOFT, alpha, shade } from './three';

export type CoinSide = 'HEADS' | 'TAILS';

export interface CoinFlight {
  id: string;
  landed: CoinSide;
  win: boolean;
}

export interface CoinflipCanvasProps {
  pick: CoinSide;
  spinning: boolean;
  flight: CoinFlight | null;
  onLanded?: () => void;
  height?: number;
  className?: string;
}

// The coin hops over Major City while the server decides, then arcs down onto
// the street marker for the side it landed: a soft touchdown and a green
// glow on a win, a slam that cracks the asphalt and floods red on a loss.
const FLIP_RATE = 11;
const LAND_MS = 1300;
const AFTER_MS = 1400;
const WIN = '#22c55e';
const LOSS = '#ef4444';

interface Landing {
  id: string;
  side: CoinSide;
  win: boolean;
  startedAt: number;
  fromX: number;
  fromY: number;
  phase0: number;
  done: boolean;
}

export function CoinflipCanvas({
  pick,
  spinning,
  flight,
  onLanded,
  height = 340,
  className,
}: CoinflipCanvasProps) {
  const reducedMotion = usePrefersReducedMotion();

  const flipRef = useRef(0);
  const coinRef = useRef({ x: 0.5, y: 0.4 });
  const landingRef = useRef<Landing | null>(null);
  const onLandedRef = useRef(onLanded);
  onLandedRef.current = onLanded;
  const flightRef = useRef(flight);
  flightRef.current = flight;

  useEffect(() => {
    if (!flight) {
      landingRef.current = null;
      return;
    }
    if (landingRef.current?.id === flight.id) return;
    landingRef.current = {
      id: flight.id,
      side: flight.landed,
      win: flight.win,
      startedAt: performance.now(),
      fromX: coinRef.current.x,
      fromY: coinRef.current.y,
      phase0: flipRef.current,
      done: false,
    };
    sfx('flip');
  }, [flight]);

  useEffect(() => {
    if (!spinning && !flight) {
      landingRef.current = null;
      flipRef.current = pick === 'HEADS' ? 0 : Math.PI;
    }
  }, [spinning, flight, pick]);

  const draw = useMemo(
    () =>
      ({ ctx, width, height: h, time, delta }: CanvasFrame) => {
        const now = performance.now();
        const t = time / 1000;
        const { streetY } = drawCity(ctx, width, h, { time: t, street: 0.72, traffic: false });

        // Two markers on the boulevard, one per face.
        const markerY = streetY + (h - streetY) * 0.5;
        const markers: Record<CoinSide, number> = { HEADS: width * 0.3, TAILS: width * 0.7 };
        const markerRx = Math.min(width * 0.14, 90);
        const markerRy = Math.max(8, (h - streetY) * 0.28);

        const landing = landingRef.current;
        const progress = landing ? (reducedMotion ? 1 : Math.min(1, (now - landing.startedAt) / LAND_MS)) : 0;
        const settled = landing !== null && progress >= 1;
        const sinceLand = settled && landing ? now - landing.startedAt - LAND_MS : 0;

        for (const side of ['HEADS', 'TAILS'] as const) {
          const mx = markers[side];
          const isPick = side === pick;
          const isLanded = settled && landing?.side === side;
          ctx.fillStyle = isLanded ? (landing!.win ? alpha(WIN, 0.3) : alpha(LOSS, 0.3)) : '#20232c';
          ctx.beginPath();
          ctx.ellipse(mx, markerY, markerRx, markerRy, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = isPick ? 3 : 1.5;
          ctx.strokeStyle = isLanded
            ? landing!.win
              ? WIN
              : LOSS
            : isPick
              ? GOLD
              : 'rgba(255,255,255,.18)';
          ctx.setLineDash(isPick || isLanded ? [] : [6, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = isPick ? GOLD_SOFT : 'rgba(255,255,255,.55)';
          ctx.font = `800 ${Math.round(Math.min(14, markerRy * 0.7))}px ${FONT.display}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(side, mx, markerY);
        }

        // Where the coin is this frame.
        const radius = Math.min(width * 0.09, h * 0.12);
        const hoverX = width / 2;
        const hoverY = h * 0.36;
        let x = hoverX;
        let y = hoverY;
        let flip = flipRef.current;

        if (landing) {
          const endX = markers[landing.side];
          const endY = markerY - radius * 0.32;
          const p = progress;
          // An arc up and across, then down hard onto the marker.
          x = landing.fromX * width + (endX - landing.fromX * width) * (p * p * (3 - 2 * p));
          const lift = Math.sin(p * Math.PI) * h * 0.22;
          y = landing.fromY * h + (endY - landing.fromY * h) * (p * p) - lift;
          const facing = landing.side === 'HEADS' ? 0 : Math.PI;
          const turns = Math.ceil((landing.phase0 + FLIP_RATE * 1.3 - facing) / (Math.PI * 2));
          const target = facing + turns * Math.PI * 2;
          flip = landing.phase0 + (target - landing.phase0) * (1 - Math.pow(1 - p, 3));
          if (settled) {
            x = endX;
            y = endY;
            flip = target;
            // A win settles with a little rebound; a loss stays slammed down.
            if (landing.win && !reducedMotion && sinceLand < 400) {
              y -= Math.abs(Math.sin((sinceLand / 400) * Math.PI)) * radius * 0.35 * (1 - sinceLand / 400);
            }
            if (!landing.done) {
              landing.done = true;
              sfx('land');
              onLandedRef.current?.();
            }
          }
        } else if (spinning && !reducedMotion) {
          flip += (FLIP_RATE * Math.min(delta, 64)) / 1000;
          // Bounces over the skyline while the result is on its way.
          y = hoverY - Math.abs(Math.sin(now / 260)) * h * 0.12;
        } else if (!spinning) {
          y = hoverY + Math.sin(now / 700) * 4;
        }
        flipRef.current = flip;
        coinRef.current = { x: x / width, y: y / h };

        // Shadow on the street, smaller the higher the coin is.
        const height01 = Math.max(0, Math.min(1, (markerY - y) / (markerY - h * 0.1)));
        const shadowX = landing ? x : hoverX;
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.beginPath();
        ctx.ellipse(shadowX, markerY, radius * (1 - height01 * 0.55), markerRy * 0.45 * (1 - height01 * 0.5), 0, 0, Math.PI * 2);
        ctx.fill();

        if (settled && landing && !landing.win) {
          const crack = reducedMotion ? 1 : Math.min(1, sinceLand / 260);
          drawCracks(ctx, x, markerY, markerRx * 1.6, crack, '#050506', 5);
          drawCracks(ctx, x, markerY, markerRx * 1.6, crack, alpha(LOSS, 0.75), 5);
          if (!reducedMotion && sinceLand < 600) {
            const dust = sinceLand / 600;
            for (let i = 0; i < 10; i += 1) {
              const a = (i / 10) * Math.PI;
              ctx.fillStyle = alpha('#8b8f99', 0.6 * (1 - dust));
              ctx.fillRect(
                x + Math.cos(a + Math.PI) * radius * (0.8 + dust * 1.6),
                markerY - Math.sin(a) * radius * dust * 1.2,
                4,
                4
              );
            }
          }
        }

        drawCoin(ctx, x, y, radius, flip);

        if (settled && landing && sinceLand < AFTER_MS) {
          const fade = 1 - sinceLand / AFTER_MS;
          ctx.fillStyle = alpha(landing.win ? WIN : LOSS, 0.22 * fade);
          ctx.fillRect(0, 0, width, h);
          if (landing.win && !reducedMotion) {
            ctx.beginPath();
            ctx.ellipse(x, markerY, markerRx * (1 + (1 - fade) * 0.8), markerRy * (1 + (1 - fade) * 0.8), 0, 0, Math.PI * 2);
            ctx.strokeStyle = alpha(WIN, fade);
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        }

        const current = flightRef.current;
        if (!landing && !spinning && !current) {
          ctx.fillStyle = 'rgba(255,255,255,.7)';
          ctx.font = `700 12px ${FONT.body}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`YOUR PICK · ${pick}`, width / 2, hoverY + radius * 1.6);
        }
      },
    [pick, spinning, reducedMotion]
  );

  const canvasRef = useCanvasRenderer(draw);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ display: 'block', width: '100%', height, borderRadius: 12 }}
      role="img"
      aria-label={
        flight
          ? `Coin landed ${flight.landed}`
          : spinning
            ? 'Coin flipping over the city'
            : `Coin resting on ${pick}`
      }
    />
  );
}

// A face-on coin turning about its horizontal axis: the disc squashes to an
// edge and back, showing H on one side and T on the other.
function drawCoin(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, flip: number) {
  const facing = Math.cos(flip);
  const squash = Math.max(0.06, Math.abs(facing));
  const edge = r * 0.16 * (1 - squash);

  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = shade(GOLD_DEEP, -0.2);
  ctx.beginPath();
  ctx.ellipse(0, edge, r, r * squash, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-r, 0, r * 2, edge);

  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * squash, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.strokeStyle = GOLD_DEEP;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.8, r * 0.8 * squash, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = alpha('#ffffff', 0.35);
  ctx.beginPath();
  ctx.ellipse(-r * 0.35, -r * 0.35 * squash, r * 0.18, r * 0.1 * squash, -0.6, 0, Math.PI * 2);
  ctx.fill();

  if (squash > 0.2) {
    ctx.scale(1, squash);
    ctx.fillStyle = CITY.signEdge;
    ctx.font = `800 ${Math.round(r * 0.95)}px ${FONT.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(facing >= 0 ? 'H' : 'T', 0, r * 0.05);
  }
  ctx.restore();
}

export default CoinflipCanvas;
