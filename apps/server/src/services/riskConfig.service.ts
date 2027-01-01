import { Prisma, type GameType } from '@prisma/client';
import { prisma } from '../config/prisma';
import { BET_LIMITS } from '../config/game.config';

const D = Prisma.Decimal;
const CACHE_TTL_MS = 3000;

export interface GameLimitView {
  gameType: GameType;
  minBet: string;
  maxWin: string;
}

export interface RiskConfigView {
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  limits: GameLimitView[];
  defaults: { minBet: string };
}

interface CacheEntry {
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  limits: Map<GameType, { minBet: Prisma.Decimal; maxWin: Prisma.Decimal }>;
  hiddenGames: ReadonlySet<GameType>;
  loadedAt: number;
}

let cache: CacheEntry | null = null;

export function invalidateRiskCache() {
  cache = null;
}

async function load(): Promise<CacheEntry> {
  if (cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache;

  const [config, limits, hidden] = await Promise.all([
    prisma.platformConfig.findUnique({ where: { id: 'singleton' } }),
    prisma.gameLimit.findMany(),
    prisma.hiddenGame.findMany({ select: { gameType: true } }),
  ]);

  cache = {
    maintenanceMode: config?.maintenanceMode ?? false,
    maintenanceMessage: config?.maintenanceMessage ?? null,
    limits: new Map(
      limits.map((l) => [
        l.gameType,
        { minBet: l.minBet, maxWin: l.maxWin },
      ])
    ),
    hiddenGames: new Set(hidden.map((row) => row.gameType)),
    loadedAt: Date.now(),
  };
  return cache;
}

/** Games an admin has taken off the site, at most CACHE_TTL_MS out of date. */
export async function hiddenGames(): Promise<GameType[]> {
  return [...(await load()).hiddenGames];
}

export class MaintenanceModeError extends Error {
  /** What a player's socket is told. */
  readonly code: string = 'MAINTENANCE_MODE';
  constructor(message: string) {
    super(message);
    this.name = 'MaintenanceModeError';
  }
}

export class GameHiddenError extends MaintenanceModeError {
  override readonly code = 'GAME_HIDDEN';
  constructor() {
    super('This game is not available right now');
    this.name = 'GameHiddenError';
  }
}

export class BetLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BetLimitError';
  }
}

export async function assertWagerAllowed(
  gameType: string,
  amount: Prisma.Decimal,
  /** More stake on a round already running, which a hidden game must let finish. */
  midRound = false
): Promise<void> {
  const state = await load();

  if (state.maintenanceMode) {
    throw new MaintenanceModeError(
      state.maintenanceMessage ?? 'Platform is in maintenance mode'
    );
  }

  if (!midRound && state.hiddenGames.has(gameType as GameType)) throw new GameHiddenError();

  const limit = state.limits.get(gameType as GameType);
  const min = limit ? limit.minBet : new D(BET_LIMITS.min);

  // There is no maximum bet; GameLimit.maxBet is kept in the schema but ignored.
  if (amount.lessThan(min)) {
    throw new BetLimitError(`bet amount below the minimum of ${min.toString()} for ${gameType}`);
  }
}

export async function capPayout(
  gameType: string,
  payout: Prisma.Decimal
): Promise<{ payout: Prisma.Decimal; capped: boolean }> {
  const state = await load();
  const limit = state.limits.get(gameType as GameType);
  if (!limit || limit.maxWin.lessThanOrEqualTo(0)) {
    return { payout, capped: false };
  }
  if (payout.greaterThan(limit.maxWin)) {
    return { payout: limit.maxWin, capped: true };
  }
  return { payout, capped: false };
}

export async function readRiskConfig(): Promise<RiskConfigView> {
  const [config, limits] = await Promise.all([
    prisma.platformConfig.findUnique({ where: { id: 'singleton' } }),
    prisma.gameLimit.findMany({ orderBy: { gameType: 'asc' } }),
  ]);

  return {
    maintenanceMode: config?.maintenanceMode ?? false,
    maintenanceMessage: config?.maintenanceMessage ?? null,
    updatedAt: config?.updatedAt?.toISOString() ?? null,
    updatedBy: config?.updatedBy ?? null,
    limits: limits.map((l) => ({
      gameType: l.gameType,
      minBet: l.minBet.toFixed(8),
      maxWin: l.maxWin.toFixed(8),
    })),
    defaults: { minBet: BET_LIMITS.min },
  };
}

export interface LimitUpdate {
  gameType: GameType;
  minBet: string;
  maxWin: string;
}

export async function writeRiskConfig(params: {
  adminId: string;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  limits: LimitUpdate[];
  auditWithin: (tx: Prisma.TransactionClient, details: Record<string, unknown>) => Promise<unknown>;
}) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.platformConfig.upsert({
      where: { id: 'singleton' },
      update: {
        maintenanceMode: params.maintenanceMode,
        maintenanceMessage: params.maintenanceMessage,
        updatedBy: params.adminId,
      },
      create: {
        id: 'singleton',
        maintenanceMode: params.maintenanceMode,
        maintenanceMessage: params.maintenanceMessage,
        updatedBy: params.adminId,
      },
    });

    for (const limit of params.limits) {
      await tx.gameLimit.upsert({
        where: { gameType: limit.gameType },
        update: {
          minBet: new D(limit.minBet),
          maxBet: new D(0),
          maxWin: new D(limit.maxWin),
          updatedBy: params.adminId,
        },
        create: {
          gameType: limit.gameType,
          minBet: new D(limit.minBet),
          maxBet: new D(0),
          maxWin: new D(limit.maxWin),
          updatedBy: params.adminId,
        },
      });
    }

    await params.auditWithin(tx, {
      maintenanceMode: params.maintenanceMode,
      maintenanceMessage: params.maintenanceMessage,
      limits: params.limits,
    });
  });

  invalidateRiskCache();
  return result;
}
