/** Parses a `take` query value into a page size between 1 and 100. */
export function clampTake(raw: unknown, fallback = 25): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), 100);
}
