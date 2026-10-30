import { Prisma } from '@prisma/client';
import { GIVEAWAY } from '@major/shared';

import { prisma } from '../config/prisma';

const D = Prisma.Decimal;

export interface GiveawayStatus {
  tickets: number;
  wagered: string;
  toNextTicket: string;
  wagerPerTicket: number;
  startsAt: string;
  drawAt: string;
}

export function ticketsFor(wagered: Prisma.Decimal): number {
  return wagered.dividedToIntegerBy(GIVEAWAY.wagerPerTicket).toNumber();
}

export async function getGiveawayStatus(userId: string): Promise<GiveawayStatus> {
  const sum = await prisma.gameSession.aggregate({
    _sum: { betAmount: true },
    where: {
      userId,
      createdAt: { gte: new Date(GIVEAWAY.startsAt), lt: new Date(GIVEAWAY.drawAt) },
    },
  });
  const wagered = sum._sum.betAmount ?? new D(0);
  const tickets = ticketsFor(wagered);
  const toNext = new D(GIVEAWAY.wagerPerTicket).mul(tickets + 1).minus(wagered);

  return {
    tickets,
    wagered: wagered.toFixed(2),
    toNextTicket: toNext.toFixed(2),
    wagerPerTicket: GIVEAWAY.wagerPerTicket,
    startsAt: new Date(GIVEAWAY.startsAt).toISOString(),
    drawAt: new Date(GIVEAWAY.drawAt).toISOString(),
  };
}
