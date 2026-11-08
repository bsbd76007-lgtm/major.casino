import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { Prisma, Role } from '@prisma/client';

import { buildApp } from '../index';
import { prisma } from '../config/prisma';
import { NotEnoughEntrantsError, holdDraw, maskedUserId } from '../services/giveaway.service';
import { seedPlayer } from './helpers/socket';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp({ logger: false });
  await app.ready();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

async function wager(userId: string, amount: string, at: Date) {
  await prisma.gameSession.create({
    data: {
      userId, gameType: 'DICE', betAmount: new Prisma.Decimal(amount), payout: new Prisma.Decimal(0),
      multiplier: 0, serverSeed: 's', clientSeed: 'c', nonce: 0, resultData: {}, createdAt: at,
    },
  });
}

describe('promotion draws', () => {
  // A period no other test writes into.
  const startsAt = new Date(Date.UTC(2020, 0, 1));
  const endsAt = new Date(Date.UTC(2020, 0, 8));
  const inside = new Date(Date.UTC(2020, 0, 3));

  it('picks only ticket holders, never twice, and publishes masked ids', async () => {
    const admin = await prisma.user.create({
      data: { email: `adm-${Math.random()}@test.local`, role: Role.ADMIN }, select: { id: true },
    });
    const a = await seedPlayer('0');
    const b = await seedPlayer('0');
    const under = await seedPlayer('0');
    await wager(a, '500', inside);
    await wager(b, '100', inside);
    await wager(under, '99', inside);

    await expect(
      holdDraw({ adminId: admin.id, title: 'Too many', startsAt, endsAt, prizes: ['1', '2', '3'] })
    ).rejects.toBeInstanceOf(NotEnoughEntrantsError);

    const draw = await holdDraw({ adminId: admin.id, title: 'Test draw', startsAt, endsAt, prizes: ['Car', 'Watch'] });
    const winners = await prisma.promotionWinner.findMany({ where: { drawId: draw.id }, orderBy: { place: 'asc' } });
    expect(new Set(winners.map((w) => w.userId))).toEqual(new Set([a, b]));
    expect(winners.map((w) => w.prize)).toEqual(['Car', 'Watch']);

    const res = await app.inject({ url: '/api/giveaway/winners' });
    const listed = res.json().draws.find((d: { id: string }) => d.id === draw.id);
    expect(listed.winners[0].id).toBe(maskedUserId(winners[0].userId));
    expect(JSON.stringify(res.json())).not.toContain(a);
    expect(await prisma.adminAuditLog.count({ where: { action: 'PROMOTION_DRAWN', adminId: admin.id } })).toBe(1);
  });

  it('keeps holding a draw for admins', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/admin/draws', payload: { title: 'x', prizes: ['y'] } });
    expect(res.statusCode).toBe(401);
  });
});
