import { Prisma, TransactionType } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';

import { prisma } from '../config/prisma';
import { getLiquidityReport } from './liquidity.service';
import { sendTelegram, siteUrl } from './telegram.service';

const D = Prisma.Decimal;
type Db = Pick<typeof prisma, 'payment' | 'transaction' | 'wallet' | 'user' | 'bonus'>;

/**
 * The Friday bonus for regular players.
 *
 * - Only deposits after a player's first FIRST_DEPOSITS_EXCLUDED count (the
 *   first deposits already have their own welcome ladder).
 * - The rate and the weekly cap are set by an admin (the 'friday' Bonus row);
 *   switching that row off closes the bonus.
 * - On Friday the player claims RATE of the counting deposits they made in the
 *   week before, as cash: no wagering, withdrawable straight away.
 * - No cash gap: the bonus is capped at LOSS_SHARE of the player's net cash
 *   loss over that same week, so it is always paid out of money that player
 *   already lost to the house (with room left for rakeback and referral
 *   commission), and at the weekly cap. Claims pause while the cash reserve
 *   coverage is in the danger zone.
 */
export const FRIDAY_BONUS = {
  lossShare: '0.5',
  firstDepositsExcluded: 5,
  /** Friday (UTC). */
  day: 5,
  /** The claim opens at this UTC hour and stays open for 24 hours. */
  openHourUtc: 12,
} as const;

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;

export interface FridayWindow {
  /** The Friday this claim belongs to, YYYY-MM-DD. */
  day: string;
  /** Deposits and play from [periodStart, opensAt) count toward it. */
  periodStart: Date;
  opensAt: Date;
  closesAt: Date;
  open: boolean;
}

/** The current claim window, or the next one if none is open right now. */
export function fridayWindow(now: Date): FridayWindow {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysBack = (now.getUTCDay() - FRIDAY_BONUS.day + 7) % 7;
  // The most recent Friday opening (today's, if it is Friday — possibly still
  // ahead this morning). Once its 24 hours are over, the next one is a week on.
  let opensAt = new Date(today - daysBack * 24 * HOUR + FRIDAY_BONUS.openHourUtc * HOUR);
  if (now.getTime() >= opensAt.getTime() + 24 * HOUR) opensAt = new Date(opensAt.getTime() + WEEK);
  const closesAt = new Date(opensAt.getTime() + 24 * HOUR);
  return {
    day: opensAt.toISOString().slice(0, 10),
    periodStart: new Date(opensAt.getTime() - WEEK),
    opensAt,
    closesAt,
    open: now >= opensAt && now < closesAt,
  };
}

/** The admin's terms, or null while the bonus is switched off. */
async function fridayTerms(db: Db): Promise<{ rate: Prisma.Decimal; cap: Prisma.Decimal } | null> {
  const row = await db.bonus.findUnique({
    where: { id: 'friday' },
    select: { rate: true, cap: true, active: true },
  });
  return row?.active && row.rate && row.cap ? { rate: row.rate, cap: row.cap } : null;
}

export interface FridayBonusQuote {
  window: { day: string; opensAt: string; closesAt: string; open: boolean };
  rate: string;
  weeklyCap: string;
  firstDepositsExcluded: number;
  /** Settled deposits so far, ever; the bonus applies from deposit 6 on. */
  depositsTotal: number;
  /** Counting deposits in the period, and RATE of them before caps. */
  qualifyingDeposits: string;
  netLoss: string;
  amount: string;
  claimed: boolean;
  paused: boolean;
}

const txHashFor = (userId: string, day: string) => `friday-bonus:${userId}:${day}`;

async function deposits(db: Db, userId: string) {
  return db.payment.findMany({
    where: { userId, transactionId: { not: null } },
    select: { amount: true, paidAmount: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
}

/** Net cash the player lost to the house in [from, to): cash staked minus cash won. */
async function netCashLoss(db: Db, walletId: string, from: Date, to: Date): Promise<Prisma.Decimal> {
  const [bets, wins] = await Promise.all([
    db.transaction.aggregate({
      _sum: { amount: true, bonusAmount: true },
      where: { walletId, type: TransactionType.BET, status: { not: 'CANCELED' }, createdAt: { gte: from, lt: to } },
    }),
    db.transaction.aggregate({
      _sum: { amount: true, bonusAmount: true },
      where: { walletId, type: TransactionType.WIN, createdAt: { gte: from, lt: to } },
    }),
  ]);
  const staked = (bets._sum.amount ?? new D(0)).minus(bets._sum.bonusAmount ?? new D(0));
  const won = (wins._sum.amount ?? new D(0)).minus(wins._sum.bonusAmount ?? new D(0));
  const loss = staked.minus(won);
  return loss.gt(0) ? loss : new D(0);
}

let pausedCache: { at: number; paused: boolean } | null = null;
const PAUSE_CACHE_MS = 60_000;

/** Claims pause while reserve coverage is in the danger zone. */
async function claimsPaused(): Promise<boolean> {
  if (pausedCache && Date.now() - pausedCache.at < PAUSE_CACHE_MS) return pausedCache.paused;
  const report = await getLiquidityReport();
  pausedCache = { at: Date.now(), paused: report.status === 'danger' };
  return pausedCache.paused;
}

/** For tests: forget the cached reserve state. */
export function resetFridayPauseCache() {
  pausedCache = null;
}

/** Null while an admin has the bonus switched off. */
export async function quoteFridayBonus(userId: string, now = new Date(), db: Db = prisma): Promise<FridayBonusQuote | null> {
  const terms = await fridayTerms(db);
  if (!terms) return null;
  const w = fridayWindow(now);
  const wallet = await db.wallet.findUnique({
    where: { userId_currency: { userId, currency: 'USD' } },
    select: { id: true },
  });
  const all = await deposits(db, userId);
  const qualifying = all
    .slice(FRIDAY_BONUS.firstDepositsExcluded)
    .filter((p) => p.createdAt >= w.periodStart && p.createdAt < w.opensAt)
    .reduce((sum, p) => sum.plus(p.paidAmount ?? p.amount), new D(0));

  const netLoss = wallet ? await netCashLoss(db, wallet.id, w.periodStart, w.opensAt) : new D(0);
  const amount = D.min(
    qualifying.mul(terms.rate),
    terms.cap,
    netLoss.mul(FRIDAY_BONUS.lossShare)
  ).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);

  const claimed = wallet
    ? (await db.transaction.count({ where: { txHash: txHashFor(userId, w.day) } })) > 0
    : false;

  return {
    window: { day: w.day, opensAt: w.opensAt.toISOString(), closesAt: w.closesAt.toISOString(), open: w.open },
    rate: terms.rate.toString(),
    weeklyCap: terms.cap.toString(),
    firstDepositsExcluded: FRIDAY_BONUS.firstDepositsExcluded,
    depositsTotal: all.length,
    qualifyingDeposits: qualifying.toFixed(2),
    netLoss: netLoss.toFixed(2),
    amount: amount.gt(0) ? amount.toFixed(2) : '0.00',
    claimed,
    paused: w.open ? await claimsPaused() : false,
  };
}

export class FridayBonusError extends Error {
  constructor(readonly code: 'not_open' | 'nothing_to_claim' | 'already_claimed' | 'paused' | 'frozen' | 'self_excluded') {
    super(code);
    this.name = 'FridayBonusError';
  }
}

/**
 * Pays this Friday's bonus as cash. The amount is recomputed inside the
 * transaction, and the txHash is unique per player and Friday, so a double
 * tap or a second instance can never pay twice.
 */
export async function claimFridayBonus(userId: string, now = new Date()): Promise<{ amount: string; balance: string }> {
  const w = fridayWindow(now);
  if (!w.open) throw new FridayBonusError('not_open');
  if (await claimsPaused()) throw new FridayBonusError('paused');

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { frozen: true, role: true, selfExcludedUntil: true } });
      if (!user || user.frozen) throw new FridayBonusError('frozen');
      if (user.selfExcludedUntil && user.selfExcludedUntil > now) throw new FridayBonusError('self_excluded');
      const quote = await quoteFridayBonus(userId, now, tx);
      if (!quote) throw new FridayBonusError('not_open');
      if (quote.claimed) throw new FridayBonusError('already_claimed');
      const amount = new D(quote.amount);
      if (amount.lte(0)) throw new FridayBonusError('nothing_to_claim');

      const wallet = await tx.wallet.findUniqueOrThrow({
        where: { userId_currency: { userId, currency: 'USD' } },
        select: { id: true },
      });
      // COMPLETED, not PENDING: this is cash, with no wagering to clear.
      await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: TransactionType.WEEKLY_BONUS,
          amount,
          status: 'COMPLETED',
          txHash: txHashFor(userId, w.day),
        },
      });
      const updated = await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { increment: amount } },
        select: { balance: true, bonusBalance: true },
      });
      return { amount: amount.toFixed(2), balance: updated.balance.plus(updated.bonusBalance).toString() };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new FridayBonusError('already_claimed');
    }
    throw err;
  }
}

function message(amount: string): string {
  const url = siteUrl();
  return [
    `🎁 Your Friday bonus is ready: $${amount} in cash, no wagering. Claim it on the Bonuses page within 24 hours.`,
    '',
    `🎁 Ваш пятничный бонус готов: $${amount} наличными, без вейджера. Заберите его на странице бонусов в течение 24 часов.`,
    ...(url ? ['', url] : []),
  ].join('\n');
}

const SEND_GAP_MS = 60;
const CHECK_EVERY_MS = 15 * 60 * 1000;

/**
 * When the Friday window opens, tells each linked Telegram account with a
 * claimable bonus that it is ready. It credits nothing: the player claims.
 * Remembers the last Friday it announced, so it sends once per instance.
 */
export function startFridayBonusNotices(log: FastifyBaseLogger): () => void {
  let announced: string | null = null;
  let running = false;
  const tick = async () => {
    const w = fridayWindow(new Date());
    if (!w.open || announced === w.day || running) return;
    running = true;
    try {
      const players = await prisma.user.findMany({
        where: {
          role: 'USER',
          frozen: false,
          deletedAt: null,
          telegramId: { not: null },
          // Never advertise to someone who has excluded themselves.
          OR: [{ selfExcludedUntil: null }, { selfExcludedUntil: { lte: new Date() } }],
        },
        select: { id: true, telegramId: true, _count: { select: { payments: true } } },
      });
      let notified = 0;
      for (const player of players) {
        if (player._count.payments <= FRIDAY_BONUS.firstDepositsExcluded || !player.telegramId) continue;
        const quote = await quoteFridayBonus(player.id);
        if (!quote || quote.claimed || new D(quote.amount).lte(0)) continue;
        if (await sendTelegram(player.telegramId, message(quote.amount))) notified += 1;
        await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
      }
      announced = w.day;
      log.info({ day: w.day, notified }, 'friday bonus notices sent');
    } catch (err) {
      log.error({ err }, 'friday bonus notices failed');
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), CHECK_EVERY_MS);
  return () => clearInterval(timer);
}
