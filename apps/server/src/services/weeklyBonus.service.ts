import { Prisma, TransactionType } from '@prisma/client';
import type { FastifyBaseLogger } from 'fastify';

import { config } from '../config';
import { prisma } from '../config/prisma';
import { BONUS_WAGER_MULTIPLIER } from './depositBonus.service';
import { sendTelegram, siteUrl } from './telegram.service';

const D = Prisma.Decimal;

/** Friday, from this UTC hour on. 12:00 UTC is 15:00 Moscow and 16:00 Yerevan. */
export const WEEKLY_BONUS_DAY = 5;
export const WEEKLY_BONUS_HOUR_UTC = 12;
const CHECK_EVERY_MS = 15 * 60 * 1000;
/** Telegram allows ~30 messages a second to different chats; stay well under. */
const SEND_GAP_MS = 60;

/** The Friday a grant belongs to, as YYYY-MM-DD; null before this week's grant time. */
export function grantDay(now: Date): string | null {
  if (now.getUTCDay() !== WEEKLY_BONUS_DAY) return null;
  if (now.getUTCHours() < WEEKLY_BONUS_HOUR_UTC) return null;
  return now.toISOString().slice(0, 10);
}

function message(amount: string): string {
  const url = siteUrl();
  return [
    `🎁 Friday bonus: $${amount} has been added to your bonus balance.`,
    `Play with it now. It becomes withdrawable cash once you have wagered ${BONUS_WAGER_MULTIPLIER}× it.`,
    '',
    `🎁 Пятничный бонус: $${amount} зачислено на ваш бонусный баланс.`,
    `Играйте уже сейчас. Его можно вывести после ставок на сумму в ${BONUS_WAGER_MULTIPLIER}× от бонуса.`,
    ...(url ? ['', url] : []),
  ].join('\n');
}

export interface WeeklyGrantResult {
  day: string;
  granted: number;
  notified: number;
  userIds: string[];
}

/**
 * Credits this Friday's bonus to every player who has made a real deposit,
 * once. Depositors only: an open signup bonus would pay anyone who scripts
 * new accounts. Each grant's txHash is unique per user and Friday, so a rerun,
 * a restart or a second server instance can never pay twice.
 */
export async function grantWeeklyBonus(
  now: Date,
  options: { notify?: (chatId: string, text: string) => Promise<boolean> } = {}
): Promise<WeeklyGrantResult | null> {
  const day = grantDay(now);
  const amount = new D(config.weeklyBonusAmount || '0');
  if (!day || !amount.isFinite() || amount.lte(0)) return null;

  const notify = options.notify ?? sendTelegram;
  const players = await prisma.user.findMany({
    where: {
      role: 'USER',
      frozen: false,
      payments: { some: { transactionId: { not: null } } },
      wallets: { some: { currency: 'USD' } },
    },
    select: {
      id: true,
      telegramId: true,
      wallets: { where: { currency: 'USD' }, select: { id: true } },
    },
  });

  const text = message(amount.toFixed(2));
  const userIds: string[] = [];
  let notified = 0;

  for (const player of players) {
    const walletId = player.wallets[0]?.id;
    if (!walletId) continue;
    try {
      await prisma.$transaction(async (tx) => {
        await tx.transaction.create({
          data: {
            walletId,
            type: TransactionType.WEEKLY_BONUS,
            amount,
            status: 'PENDING',
            txHash: `weekly-bonus:${player.id}:${day}`,
          },
        });
        await tx.wallet.update({
          where: { id: walletId },
          data: { bonusBalance: { increment: amount } },
        });
      });
    } catch (err) {
      // Already granted this Friday: the unique txHash rolled the credit back.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
      throw err;
    }
    userIds.push(player.id);

    if (player.telegramId) {
      if (await notify(player.telegramId, text)) notified += 1;
      await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
    }
  }

  return { day, granted: userIds.length, notified, userIds };
}

/** Checks every 15 minutes and runs the grant once Friday's grant time passes. */
export function startWeeklyBonus(
  log: FastifyBaseLogger,
  onGranted?: (userIds: string[]) => void
): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const result = await grantWeeklyBonus(new Date());
      if (result && result.granted > 0) {
        log.info(
          { day: result.day, granted: result.granted, notified: result.notified },
          'weekly bonus granted'
        );
        onGranted?.(result.userIds);
      }
    } catch (err) {
      log.error({ err }, 'weekly bonus run failed');
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), CHECK_EVERY_MS);
  return () => clearInterval(timer);
}

// What the bonuses page shows: the amount and the next time it is paid.
export function weeklyBonusInfo(now = new Date()) {
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), WEEKLY_BONUS_HOUR_UTC)
  );
  let days = (WEEKLY_BONUS_DAY - now.getUTCDay() + 7) % 7;
  if (days === 0 && now >= next) days = 7;
  next.setUTCDate(next.getUTCDate() + days);
  return { amount: new D(config.weeklyBonusAmount || '0').toFixed(2), nextAt: next.toISOString() };
}
