// The weekly race: every settled bet scores its stake in USD as points, the
// week runs Monday 00:00 to Sunday 23:59:59 UTC, and the top 100 share the
// pool. Shared so the page and the leaderboard agree on the week and prizes.

export const WEEKLY_RACE = {
  id: 'weekly-race',
  prizePool: '100000',
  currency: 'USDT',
  places: 100,
  // Inclusive place ranges and the prize for each place in the range.
  prizes: [
    { from: 1, to: 1, prize: '20000' },
    { from: 2, to: 2, prize: '12000' },
    { from: 3, to: 3, prize: '8000' },
    { from: 4, to: 10, prize: '3000' },
    { from: 11, to: 25, prize: '1000' },
    { from: 26, to: 50, prize: '600' },
    { from: 51, to: 100, prize: '180' },
  ],
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

// Monday 00:00 UTC of the week containing `at`.
export function raceWeekStart(at: Date | number = Date.now()): Date {
  const date = new Date(at);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const sinceMonday = (new Date(midnight).getUTCDay() + 6) % 7;
  return new Date(midnight - sinceMonday * DAY_MS);
}

export function raceWeekEnd(at: Date | number = Date.now()): Date {
  return new Date(raceWeekStart(at).getTime() + 7 * DAY_MS);
}

export function racePrizeFor(place: number): string | null {
  const band = WEEKLY_RACE.prizes.find((p) => place >= p.from && place <= p.to);
  return band ? band.prize : null;
}

// Prize tournaments: the same scoring as the race, over a calendar month or
// quarter, with goods for the top places. `minWager` is the points a player
// needs to qualify for a prize, so a quiet period can't hand one out cheaply.
export const PRIZE_TOURNAMENTS = [
  { id: 'car', period: 'quarter', winners: 1, minWager: '2000000' },
  { id: 'macbook', period: 'month', winners: 1, minWager: '150000' },
  { id: 'iphone', period: 'month', winners: 3, minWager: '60000' },
] as const;

export const TOURNAMENT_IDS = [WEEKLY_RACE.id, ...PRIZE_TOURNAMENTS.map((t) => t.id)] as const;

// The window a tournament is running in at `at`, or null for an unknown id.
export function tournamentWindow(
  id: string,
  at: Date | number = Date.now()
): { startsAt: Date; endsAt: Date } | null {
  if (id === WEEKLY_RACE.id) return { startsAt: raceWeekStart(at), endsAt: raceWeekEnd(at) };
  const tournament = PRIZE_TOURNAMENTS.find((t) => t.id === id);
  if (!tournament) return null;
  const date = new Date(at);
  const months = tournament.period === 'quarter' ? 3 : 1;
  const first = Math.floor(date.getUTCMonth() / months) * months;
  return {
    startsAt: new Date(Date.UTC(date.getUTCFullYear(), first, 1)),
    endsAt: new Date(Date.UTC(date.getUTCFullYear(), first + months, 1)),
  };
}
