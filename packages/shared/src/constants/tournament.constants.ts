// Prize tournaments, shown on the Free Money page: every settled bet scores
// its stake in USD as points over a calendar month or quarter (UTC), and the
// top places win the prize. `minWager` is the points a player needs to
// qualify, so a quiet period can't hand a prize out cheaply. Shared so the
// page and the leaderboard agree on the window.
export const PRIZE_TOURNAMENTS = [
  { id: 'car', period: 'quarter', winners: 1, minWager: '2000000' },
  { id: 'macbook', period: 'month', winners: 1, minWager: '150000' },
  { id: 'iphone', period: 'month', winners: 3, minWager: '60000' },
] as const;

export type PrizeTournament = (typeof PRIZE_TOURNAMENTS)[number];

export const TOURNAMENT_IDS = PRIZE_TOURNAMENTS.map((t) => t.id);

// The window a tournament is running in at `at`, or null for an unknown id.
export function tournamentWindow(
  id: string,
  at: Date | number = Date.now()
): { startsAt: Date; endsAt: Date } | null {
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
