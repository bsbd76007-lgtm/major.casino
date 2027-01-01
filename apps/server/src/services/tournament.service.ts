import { Prisma } from '@prisma/client';
import { calendarWindow } from '@major/shared';

import { prisma } from '../config/prisma';

export type DrawId = 'urus' | 'mega';

export interface Window {
  startsAt: Date;
  endsAt: Date;
}

// Everything but the picture, which is only read by the route that serves it.
export const TOURNAMENT_FIELDS = {
  id: true,
  kind: true,
  nameEn: true,
  nameRu: true,
  prizeEn: true,
  prizeRu: true,
  ledeEn: true,
  ledeRu: true,
  winners: true,
  minWager: true,
  period: true,
  startsAt: true,
  endsAt: true,
  active: true,
  imageAt: true,
} satisfies Prisma.TournamentSelect;

export type TournamentRow = Prisma.TournamentGetPayload<{ select: typeof TOURNAMENT_FIELDS }>;

export function windowOf(
  row: Pick<TournamentRow, 'period' | 'startsAt' | 'endsAt'>,
  at: Date | number = Date.now()
): Window | null {
  if (row.period === 'month' || row.period === 'quarter') return calendarWindow(row.period, at);
  return row.startsAt && row.endsAt ? { startsAt: row.startsAt, endsAt: row.endsAt } : null;
}

export function listTournaments() {
  return prisma.tournament.findMany({
    select: TOURNAMENT_FIELDS,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
}

export async function drawWindow(id: DrawId): Promise<Window | null> {
  const row = await prisma.tournament.findUnique({ where: { id }, select: TOURNAMENT_FIELDS });
  return row && windowOf(row);
}

export function serializeTournament(row: TournamentRow) {
  const window = windowOf(row);
  return {
    id: row.id,
    kind: row.kind,
    name: { en: row.nameEn, ru: row.nameRu },
    prize: { en: row.prizeEn, ru: row.prizeRu },
    lede: { en: row.ledeEn, ru: row.ledeRu },
    winners: row.winners,
    minWager: row.minWager.toString(),
    period: row.period,
    startsAt: window?.startsAt.toISOString() ?? null,
    endsAt: window?.endsAt.toISOString() ?? null,
    active: row.active,
    // Versioned, so a replaced picture is fetched again.
    image: row.imageAt ? `/api/tournaments/${row.id}/image?v=${row.imageAt.getTime()}` : null,
  };
}
