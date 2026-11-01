'use client';

import { useEffect, useRef, useState } from 'react';

import { formatDecimalString, isDecimalString } from '@/lib/decimal';
import { sfx } from '@/lib/sound';

// How long a win takes to count up. A big one runs longer so it lands.
export function countUpMs(big: boolean): number {
  return big ? 2400 : 1300;
}

// Rolls a settled amount up from zero instead of printing it whole. The
// in-between frames are display only (a float is fine for those); the last
// frame is the exact decimal string, formatted, so nothing drifts.
export function CountUp({
  value,
  durationMs,
  ticking = false,
  onDone,
}: {
  value: string;
  durationMs: number;
  // Clicks like a counter while it runs.
  ticking?: boolean;
  onDone?: () => void;
}) {
  const exact = isDecimalString(value) ? formatDecimalString(value, 2) : value;
  const [shown, setShown] = useState(() => formatDecimalString('0', 2));
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const target = Number(value);
    const still =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!Number.isFinite(target) || target <= 0 || still) {
      setShown(exact);
      doneRef.current?.();
      return;
    }
    const startedAt = performance.now();
    let lastTick = 0;
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startedAt) / durationMs);
      // Fast at first, then the last digits crawl in.
      const eased = 1 - Math.pow(1 - t, 3);
      if (t >= 1) {
        setShown(exact);
        doneRef.current?.();
        return;
      }
      setShown(formatDecimalString((target * eased).toFixed(2), 2));
      if (ticking && now - lastTick > 70 + t * 90) {
        lastTick = now;
        sfx('tick');
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, exact, durationMs, ticking]);

  return <>{shown}</>;
}

export default CountUp;
