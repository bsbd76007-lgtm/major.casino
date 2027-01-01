import { randomInt } from 'crypto';

import { Prisma } from '@prisma/client';
import { GIVEAWAY, MEGA_DRAW } from '@major/shared';

import { prisma } from '../config/prisma';
import { auditWithin } from './audit.service';
import { drawWindow, type Window } from './tournament.service';

const D = Prisma.Decimal;

export interface GiveawayStatus {
  tickets: number;
  wagered: string;
  toNextTicket: string;
  wagerPerTicket: number;
  mega: { megaTickets: number; tickets: number };
}

export type DrawKind = 'wager' | 'mega';

// A Chicken Road round that reached the end of the road: only the server sets
// `auto`, when the last lane cashes the round out. Smaller stakes don't count.
const FULL_ROAD = {
  gameType: 'CHICKEN',
  resultData: { path: ['auto'], equals: true },
  betAmount: { gte: MEGA_DRAW.minBetUsd },
} satisfies Prisma.GameSessionWhereInput;

// Whether a completed road on this stake earns a ticket right now.
export async function earnsMegaTicket(stake: string): Promise<boolean> {
  return new D(stake).gte(MEGA_DRAW.minBetUsd) && (await megaDrawOpen());
}

export async function megaDrawOpen(at = new Date()): Promise<boolean> {
  const window = await drawWindow('mega');
  return window !== null && at >= window.startsAt && at < window.endsAt;
}

// A draw with no schedule counts nothing.
const during = (window: Window | null) => ({
  gte: window?.startsAt ?? new Date(0),
  lt: window?.endsAt ?? new Date(0),
});

export function ticketsFor(wagered: Prisma.Decimal): number {
  return wagered.dividedToIntegerBy(GIVEAWAY.wagerPerTicket).toNumber();
}

export async function getGiveawayStatus(userId: string): Promise<GiveawayStatus> {
  const [urus, mega] = await Promise.all([drawWindow('urus'), drawWindow('mega')]);
  const [sum, megaTickets] = await Promise.all([
    prisma.gameSession.aggregate({
      _sum: { betAmount: true },
      where: {
        userId,
        createdAt: during(urus),
      },
    }),
    prisma.gameSession.count({
      where: {
        userId,
        ...FULL_ROAD,
        createdAt: during(mega),
      },
    }),
  ]);
  const wagered = sum._sum.betAmount ?? new D(0);
  const tickets = ticketsFor(wagered);
  const toNext = new D(GIVEAWAY.wagerPerTicket).mul(tickets + 1).minus(wagered);

  return {
    tickets,
    wagered: wagered.toFixed(2),
    toNextTicket: toNext.toFixed(2),
    wagerPerTicket: GIVEAWAY.wagerPerTicket,
    mega: { megaTickets, tickets: megaTickets * MEGA_DRAW.ticketsPerMega },
  };
}

export class NotEnoughEntrantsError extends Error {
  constructor() {
    super('Fewer eligible players than prizes');
    this.name = 'NotEnoughEntrantsError';
  }
}

// Winners appear publicly by the end of their id only.
export function maskedUserId(userId: string): string {
  return `ID ***${userId.slice(-4)}`;
}

export async function listPastDraws() {
  const draws = await prisma.promotionDraw.findMany({
    orderBy: { drawnAt: 'desc' },
    take: 20,
    include: { winners: { orderBy: { place: 'asc' } } },
  });
  return draws.map((draw) => ({
    id: draw.id,
    title: draw.title,
    startsAt: draw.startsAt.toISOString(),
    endsAt: draw.endsAt.toISOString(),
    drawnAt: draw.drawnAt.toISOString(),
    winners: draw.winners.map((w) => ({
      place: w.place,
      id: maskedUserId(w.userId),
      prize: w.prize,
    })),
  }));
}

// Holds a draw over real play in [startsAt, endsAt). A 'wager' draw gives one
// ticket per wagerPerTicket staked; a 'mega' draw gives ticketsPerMega for each
// completed Chicken Road at or above the minimum bet. One prize per place, nobody winning twice. Tickets
// are picked with a cryptographic random source, and the draw, its winners
// and the audit entry commit together.
export async function holdDraw(input: {
  adminId: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  prizes: string[];
  wagerPerTicket?: number;
  kind?: DrawKind;
}) {
  const mega = input.kind === 'mega';
  // Stored as 0 when stakes earned no tickets.
  const wagerPerTicket = mega ? 0 : (input.wagerPerTicket ?? GIVEAWAY.wagerPerTicket);
  const rows = await prisma.gameSession.groupBy({
    by: ['userId'],
    where: {
      createdAt: { gte: input.startsAt, lt: input.endsAt },
      user: { frozen: false, deletedAt: null, role: 'USER' },
      ...(mega ? FULL_ROAD : {}),
    },
    _sum: { betAmount: true },
    _count: { _all: true },
  });
  const pool = rows
    .map((row) => ({
      userId: row.userId,
      tickets: mega
        ? row._count._all * MEGA_DRAW.ticketsPerMega
        : (row._sum.betAmount ?? new D(0)).dividedToIntegerBy(wagerPerTicket).toNumber(),
    }))
    .filter((entry) => entry.tickets > 0);
  if (pool.length < input.prizes.length) throw new NotEnoughEntrantsError();

  const ticketsInDraw = pool.reduce((sum, entry) => sum + entry.tickets, 0);
  const remaining = [...pool];
  const winners = input.prizes.map((prize, i) => {
    let pick = randomInt(remaining.reduce((sum, entry) => sum + entry.tickets, 0));
    const at = remaining.findIndex((entry) => {
      if (pick < entry.tickets) return true;
      pick -= entry.tickets;
      return false;
    });
    const [winner] = remaining.splice(at, 1);
    return { userId: winner.userId, place: i + 1, prize };
  });

  return prisma.$transaction(async (tx) => {
    const draw = await tx.promotionDraw.create({
      data: {
        title: input.title,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        wagerPerTicket,
        ticketsInDraw,
        winners: { create: winners },
      },
    });
    await auditWithin(tx, {
      adminId: input.adminId,
      action: 'PROMOTION_DRAWN',
      details: { drawId: draw.id, title: input.title, kind: input.kind ?? 'wager', ticketsInDraw, winners },
    });
    return draw;
  });
}
