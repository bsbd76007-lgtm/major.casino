// A repeating tournament runs over a calendar month or quarter, UTC. The
// tournaments themselves live in the database and are edited in the admin panel.
export type TournamentPeriod = 'month' | 'quarter';

export function calendarWindow(
  period: TournamentPeriod,
  at: Date | number = Date.now()
): { startsAt: Date; endsAt: Date } {
  const date = new Date(at);
  const months = period === 'quarter' ? 3 : 1;
  const first = Math.floor(date.getUTCMonth() / months) * months;
  return {
    startsAt: new Date(Date.UTC(date.getUTCFullYear(), first, 1)),
    endsAt: new Date(Date.UTC(date.getUTCFullYear(), first + months, 1)),
  };
}
