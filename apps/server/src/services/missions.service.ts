import { prisma } from '../config/prisma';

// Daily missions and the play streak, worked out from settled rounds. They
// track progress only: no money moves here, because the rewards policy keeps
// free-money payouts out unless someone decides what they should be.
export const DAILY_MISSIONS = [
  { id: 'rounds', target: 10 },
  { id: 'games', target: 3 },
  { id: 'wager', target: 50 },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (at: Date | number) => Math.floor(new Date(at).getTime() / DAY_MS);

export async function getMissions(userId: string, now = new Date()) {
  const today = new Date(dayNumber(now) * DAY_MS);
  const [rounds, games, wagered, days] = await Promise.all([
    prisma.gameSession.count({ where: { userId, createdAt: { gte: today } } }),
    prisma.gameSession.findMany({
      where: { userId, createdAt: { gte: today } },
      distinct: ['gameType'],
      select: { gameType: true },
    }),
    prisma.gameSession.aggregate({ where: { userId, createdAt: { gte: today } }, _sum: { betAmount: true } }),
    prisma.gameSession.findMany({
      where: { userId, createdAt: { gte: new Date(today.getTime() - 90 * DAY_MS) } },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const played = new Set(days.map((row) => dayNumber(row.createdAt)));
  // A streak survives until the end of today: not yet played today still counts yesterday's.
  let cursor = dayNumber(now);
  if (!played.has(cursor)) cursor -= 1;
  let streak = 0;
  while (played.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }

  const progress = { rounds, games: games.length, wager: Number(wagered._sum.betAmount ?? 0) };
  return {
    streak,
    missions: DAILY_MISSIONS.map((m) => ({
      id: m.id,
      target: m.target,
      progress: Math.min(m.target, progress[m.id]),
      done: progress[m.id] >= m.target,
    })),
  };
}
