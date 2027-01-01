import { Prisma } from '@prisma/client';

import { prisma } from '../config/prisma';

// Deposit limits and self-exclusion.
//
// A limit can be tightened at once; loosening or removing it waits LOOSEN_MS,
// so it cannot be undone in the heat of the moment. Self-exclusion can only be
// extended, never shortened, by the player or through the API. It blocks bets,
// demo play, deposits and bonuses; withdrawals and rounds already under way
// stay open, so nobody's money is trapped.

const D = Prisma.Decimal;
type Db = Prisma.TransactionClient;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
export const LOOSEN_MS = DAY;

/** Rolling windows, not calendar ones: a limit does not reset at midnight. */
export const LIMIT_PERIODS = { day: DAY, week: 7 * DAY, month: 30 * DAY } as const;
export type LimitPeriod = keyof typeof LIMIT_PERIODS;
const PERIODS = Object.keys(LIMIT_PERIODS) as LimitPeriod[];
export const isLimitPeriod = (v: unknown): v is LimitPeriod =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(LIMIT_PERIODS, v);

/** An unpaid invoice can still be paid, so it holds its amount this long. */
const OPEN_INVOICE_MS = DAY;

export const EXCLUSIONS = {
  '24h': DAY,
  '7d': 7 * DAY,
  '30d': 30 * DAY,
  '6m': 183 * DAY,
  '1y': 365 * DAY,
  permanent: null,
} as const;
export type ExclusionLength = keyof typeof EXCLUSIONS;
export const isExclusionLength = (v: unknown): v is ExclusionLength =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(EXCLUSIONS, v);

/** "Permanent" is this date, so one comparison covers every exclusion. */
export const FOREVER = new Date('9999-12-31T00:00:00.000Z');

export class SelfExcludedError extends Error {
  constructor(readonly until: Date) {
    super('You have excluded yourself from playing');
    this.name = 'SelfExcludedError';
  }
}

export class DepositLimitError extends Error {
  constructor(
    readonly period: LimitPeriod,
    readonly remaining: string
  ) {
    super('This deposit would go over your deposit limit');
    this.name = 'DepositLimitError';
  }
}

export class ShorterExclusionError extends Error {
  constructor() {
    super('A self-exclusion can be extended but not shortened');
    this.name = 'ShorterExclusionError';
  }
}

export function assertNotExcluded(until: Date | null | undefined, now = new Date()) {
  if (until && until > now) throw new SelfExcludedError(until);
}

export async function assertMayPlay(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { selfExcludedUntil: true },
  });
  assertNotExcluded(user?.selfExcludedUntil);
}

interface LimitRow {
  amount: Prisma.Decimal | null;
  pendingAmount: Prisma.Decimal | null;
  pendingAt: Date | null;
}

/** The limit in force now; null is no limit. */
function inForce(row: LimitRow | undefined, now: Date): Prisma.Decimal | null {
  if (!row) return null;
  return row.pendingAt && row.pendingAt <= now ? row.pendingAmount : row.amount;
}

async function depositedSince(userId: string, since: Date, now: Date): Promise<Prisma.Decimal> {
  const [credited, open] = await Promise.all([
    // updatedAt is when a deposit was credited: nothing touches the row after.
    prisma.payment.findMany({
      where: { userId, transactionId: { not: null }, updatedAt: { gte: since } },
      select: { amount: true, paidAmount: true },
    }),
    prisma.payment.aggregate({
      _sum: { amount: true },
      where: {
        userId,
        transactionId: null,
        status: { notIn: ['FAILED', 'CANCELLED', 'EXPIRED'] },
        createdAt: { gte: new Date(now.getTime() - OPEN_INVOICE_MS) },
      },
    }),
  ]);
  return credited.reduce(
    (sum, p) => sum.plus(p.paidAmount ?? p.amount),
    open._sum.amount ?? new D(0)
  );
}

export async function getSaferPlay(userId: string, now = new Date()) {
  const [user, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { selfExcludedUntil: true } }),
    prisma.depositLimit.findMany({ where: { userId } }),
  ]);
  const until = user?.selfExcludedUntil ?? null;
  const limits = await Promise.all(
    PERIODS.map(async (period) => {
      const row = rows.find((r) => r.period === period);
      const amount = inForce(row, now);
      const waiting = row?.pendingAt && row.pendingAt > now ? row : null;
      const used = amount
        ? await depositedSince(userId, new Date(now.getTime() - LIMIT_PERIODS[period]), now)
        : null;
      return {
        period,
        amount: amount?.toFixed(2) ?? null,
        remaining: amount && used ? D.max(amount.minus(used), 0).toFixed(2, D.ROUND_DOWN) : null,
        pending: waiting
          ? { amount: waiting.pendingAmount?.toFixed(2) ?? null, at: waiting.pendingAt!.toISOString() }
          : null,
      };
    })
  );
  const excluded = until !== null && until > now;
  return {
    exclusion: excluded
      ? { until: until >= FOREVER ? null : until.toISOString(), permanent: until >= FOREVER }
      : null,
    limits,
  };
}

/** Tightening applies at once; loosening and removing (null) wait LOOSEN_MS. */
export async function setDepositLimit(
  userId: string,
  period: LimitPeriod,
  next: string | null,
  now = new Date()
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const where = { userId_period: { userId, period } };
    const row = await tx.depositLimit.findUnique({ where });
    const current = inForce(row ?? undefined, now);
    const amount = next === null ? null : new D(next);

    const loosens = current !== null && (amount === null || amount.gt(current));
    const data = loosens
      ? { amount: current, pendingAmount: amount, pendingAt: new Date(now.getTime() + LOOSEN_MS) }
      : { amount, pendingAmount: null, pendingAt: null };
    await tx.depositLimit.upsert({
      where,
      update: { ...data, updatedAt: now },
      create: { userId, period, ...data },
    });
  });
}

export async function selfExclude(
  userId: string,
  length: ExclusionLength,
  now = new Date()
): Promise<Date> {
  const ms = EXCLUSIONS[length];
  const until = ms === null ? FOREVER : new Date(now.getTime() + ms);
  await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { selfExcludedUntil: true },
    });
    if (user.selfExcludedUntil && user.selfExcludedUntil > until) throw new ShorterExclusionError();
    await tx.user.update({
      where: { id: userId },
      data: { selfExcludedAt: now, selfExcludedUntil: until },
    });
  });
  return until;
}

const lockUser = (tx: Db, userId: string) =>
  tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

const opening = new Map<string, Promise<unknown>>();

/**
 * Runs `open` (which creates the invoice) only if the deposit is allowed. One
 * at a time per player, so two requests at once cannot both fit under the
 * same remaining limit.
 */
export async function withinDepositRules<T>(
  userId: string,
  amount: Prisma.Decimal,
  open: () => Promise<T>
): Promise<T> {
  const before = opening.get(userId) ?? Promise.resolve();
  const run = before.catch(() => undefined).then(async () => {
    await assertMayPlay(userId);
    const { limits } = await getSaferPlay(userId);
    const over = limits
      .filter((l) => l.remaining !== null && amount.gt(l.remaining))
      .sort((a, b) => Number(a.remaining) - Number(b.remaining))[0];
    if (over) throw new DepositLimitError(over.period, over.remaining!);
    return open();
  });
  opening.set(userId, run);
  try {
    return await run;
  } finally {
    if (opening.get(userId) === run) opening.delete(userId);
  }
}
