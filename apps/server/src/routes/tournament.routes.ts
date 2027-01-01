import type { FastifyInstance } from 'fastify';

import { prisma } from '../config/prisma';
import { identityFromRequest } from '../middleware/auth';
import { TOURNAMENT_FIELDS, listTournaments, serializeTournament, windowOf } from '../services/tournament.service';
import { publicHandle } from './games/bets.routes';

const BOARD_PLACES = 100;

// Routes for the public tournament list, pictures and leaderboards.
//
// Standings for a tournament's current window: total stake per player, highest
// first. Players appear under the same public handle the live feed uses, never
// by email.
export function registerTournamentRoutes(app: FastifyInstance) {
  app.get('/api/tournaments', async () => {
    const rows = (await listTournaments()).filter((row) => row.active).map(serializeTournament);
    return {
      tournaments: rows.filter((row) => row.kind === 'leaderboard'),
      draws: rows.filter((row) => row.kind === 'draw'),
    };
  });

  app.get<{ Params: { id: string } }>('/api/tournaments/:id/image', async (req, reply) => {
    const row = await prisma.tournament.findUnique({ where: { id: req.params.id }, select: { image: true } });
    if (!row?.image) return reply.code(404).send({ error: 'not_found' });
    return reply
      .header('content-type', 'image/jpeg')
      .header('cross-origin-resource-policy', 'cross-origin')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(Buffer.from(row.image));
  });

  app.get<{ Params: { id: string } }>('/api/tournaments/:id', async (req, reply) => {
    const row = await prisma.tournament.findUnique({ where: { id: req.params.id }, select: TOURNAMENT_FIELDS });
    const window = row?.active && row.kind === 'leaderboard' ? windowOf(row) : null;
    if (!window) return reply.code(404).send({ error: 'unknown_tournament' });
    const { startsAt, endsAt } = window;

    const rows = await prisma.gameSession.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: startsAt, lt: endsAt } },
      _sum: { betAmount: true },
      orderBy: { _sum: { betAmount: 'desc' } },
      take: BOARD_PLACES,
    });

    const entries = rows.map((row, i) => ({
      place: i + 1,
      handle: publicHandle(row.userId),
      points: (row._sum.betAmount ?? 0).toString(),
      you: false,
      userId: row.userId,
    }));

    const identity = identityFromRequest(req);
    let you: { place: number | null; points: string } | null = null;
    if (identity) {
      const mine = entries.find((e) => e.userId === identity.userId);
      if (mine) {
        mine.you = true;
        you = { place: mine.place, points: mine.points };
      } else {
        const own = await prisma.gameSession.aggregate({
          where: { userId: identity.userId, createdAt: { gte: startsAt, lt: endsAt } },
          _sum: { betAmount: true },
        });
        you = { place: null, points: (own._sum.betAmount ?? 0).toString() };
      }
    }

    return {
      id: req.params.id,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      entries: entries.map(({ userId: _userId, ...rest }) => rest),
      you,
    };
  });
}
