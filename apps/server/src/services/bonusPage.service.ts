import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';

// What the bonuses page offers, as an admin has set it up. The money itself is
// paid in depositBonus.service and fridayBonus.service, from the same rows.

export type BonusKind = 'deposit' | 'friday' | 'card';

/** Where an information card's button may lead. */
export const CARD_LINKS = ['deposit', 'games', 'vip', 'free-money', 'referrals'] as const;

// Everything but the picture, which is only read by the route that serves it.
export const BONUS_FIELDS = {
  id: true,
  kind: true,
  deposit: true,
  nameEn: true,
  nameRu: true,
  textEn: true,
  textRu: true,
  rate: true,
  cap: true,
  link: true,
  active: true,
  imageAt: true,
} satisfies Prisma.BonusSelect;

type BonusRow = Prisma.BonusGetPayload<{ select: typeof BONUS_FIELDS }>;

export function serializeBonus(row: BonusRow) {
  return {
    id: row.id,
    kind: row.kind as BonusKind,
    deposit: row.deposit,
    /** Empty for a built-in bonus that uses the site's own wording. */
    name: { en: row.nameEn, ru: row.nameRu },
    text: { en: row.textEn, ru: row.textRu },
    /** A fraction: 1.5 is 150%. */
    rate: row.rate?.toString() ?? null,
    cap: row.cap?.toString() ?? null,
    link: row.link,
    active: row.active,
    // Versioned, so a replaced picture is fetched again.
    image: row.imageAt ? `/api/bonuses/${row.id}/image?v=${row.imageAt.getTime()}` : null,
  };
}

export type BonusView = ReturnType<typeof serializeBonus>;

export async function listBonuses(where: Prisma.BonusWhereInput = {}): Promise<BonusView[]> {
  const rows = await prisma.bonus.findMany({
    where,
    select: BONUS_FIELDS,
    orderBy: [{ deposit: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
  });
  return rows.map(serializeBonus);
}
