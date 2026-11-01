import { Prisma, TransactionType } from '@prisma/client';
import {
  normalizeUsername,
  usernamePrice,
  usernameProblem,
  type UsernameProblem,
} from '@major/shared';

import { prisma } from '../config/prisma';
import {
  AccountFrozenError,
  InsufficientFundsError,
  WalletNotFoundError,
} from './ledger.service';

const D = Prisma.Decimal;

export class UsernameTakenError extends Error {
  constructor() {
    super('Username is taken');
    this.name = 'UsernameTakenError';
  }
}

export class InvalidUsernameError extends Error {
  constructor(readonly problem: UsernameProblem) {
    super(`Invalid username: ${problem}`);
    this.name = 'InvalidUsernameError';
  }
}

export interface UsernameQuote {
  name: string;
  problem: UsernameProblem | null;
  available: boolean;
  price: string;
}

export async function quoteUsername(raw: string): Promise<UsernameQuote> {
  const name = normalizeUsername(raw);
  const problem = usernameProblem(name);
  const price = usernamePrice(name);
  if (problem) return { name, problem, available: false, price };
  const taken = await prisma.reservedUsername.findUnique({ where: { name }, select: { id: true } });
  return { name, problem: null, available: !taken, price };
}

export async function listUsernames(userId: string) {
  const rows = await prisma.reservedUsername.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: { name: true, price: true, createdAt: true },
  });
  return rows.map((row) => ({
    name: row.name,
    price: row.price.toString(),
    createdAt: row.createdAt.toISOString(),
  }));
}

// Buys `raw` for the player with cash (never bonus money). The debit, its
// ledger entry and the name itself are written in one transaction, so a name
// is never held without being paid for, nor paid for without being held —
// and two buyers racing for one name cannot both be charged.
export async function purchaseUsername(input: { userId: string; name: string; currency?: string }) {
  const currency = input.currency ?? 'USD';
  const name = normalizeUsername(input.name);
  const problem = usernameProblem(name);
  if (problem) throw new InvalidUsernameError(problem);
  const price = new D(usernamePrice(name));

  try {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: input.userId },
        select: { frozen: true },
      });
      if (user?.frozen) throw new AccountFrozenError();

      if (await tx.reservedUsername.findUnique({ where: { name }, select: { id: true } })) {
        throw new UsernameTakenError();
      }

      const wallet = await tx.wallet.findUnique({
        where: { userId_currency: { userId: input.userId, currency } },
        select: { id: true },
      });
      if (!wallet) throw new WalletNotFoundError();

      const debited = await tx.wallet.updateMany({
        where: { id: wallet.id, balance: { gte: price } },
        data: { balance: { decrement: price } },
      });
      if (debited.count !== 1) throw new InsufficientFundsError();

      const record = await tx.transaction.create({
        data: {
          walletId: wallet.id,
          type: TransactionType.USERNAME_PURCHASE,
          amount: price,
          status: 'COMPLETED',
          txHash: `username:${name}`,
        },
        select: { id: true },
      });

      await tx.reservedUsername.create({
        data: { name, userId: input.userId, price, transactionId: record.id },
      });

      const updated = await tx.wallet.findUniqueOrThrow({
        where: { id: wallet.id },
        select: { balance: true },
      });
      return { name, price: price.toString(), balance: updated.balance.toString() };
    });
  } catch (err) {
    // The unique index is the final word when two purchases race past the
    // availability check at once.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new UsernameTakenError();
    }
    throw err;
  }
}
