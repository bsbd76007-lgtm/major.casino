import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { prisma } from '../config/prisma';
import { MIGRATIONS_DIR, applyPendingMigrations, splitStatements } from '../db/applyMigrations';

const quiet = { info: () => {}, warn: () => {}, error: () => {} };
let dir: string;

const write = (name: string, sql: string) => {
  mkdirSync(join(dir, name), { recursive: true });
  writeFileSync(join(dir, name, 'migration.sql'), sql);
};

const recorded = async (name: string) =>
  (await prisma.$queryRaw<Array<{ n: number }>>`
    SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = ${name}`)[0].n;

const tableExists = async (table: string) =>
  (await prisma.$queryRaw<Array<{ ok: boolean }>>`SELECT to_regclass(${`public."${table}"`}) IS NOT NULL AS ok`)[0].ok;

const NAMES = ['99990101000000_runner_probe', '99990101000001_runner_fail', '00000000000000_runner_old'];

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'major-migrations-'));
});

afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS "RunnerProbe"');
  await prisma.$executeRawUnsafe('DROP TABLE IF EXISTS "RunnerFail"');
  for (const name of NAMES) {
    await prisma.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name = ${name}`;
  }
  await prisma.$disconnect();
});

describe('splitStatements', () => {
  it('keeps $$ blocks, quoted semicolons and drops comments', () => {
    const parts = splitStatements(`-- a comment; with a semicolon
CREATE TABLE "A" (x TEXT DEFAULT 'a;b');
DO $$ BEGIN
  IF true THEN PERFORM 1; END IF;
END $$;
SELECT 1`);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toContain("'a;b'");
    expect(parts[1]).toMatch(/^DO \$\$ BEGIN[\s\S]*END \$\$$/);
  });
});

describe('applyPendingMigrations', () => {
  it('applies a new migration once, records it like Prisma, and is a no-op after', async () => {
    write(
      NAMES[0],
      `CREATE TABLE "RunnerProbe" ("id" TEXT NOT NULL, "note" TEXT DEFAULT 'x;y');
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE relname = 'RunnerProbe_id_idx') THEN
    CREATE INDEX "RunnerProbe_id_idx" ON "RunnerProbe"("id");
  END IF;
END $$;`
    );
    const first = await applyPendingMigrations(quiet, dir);
    expect(first.applied).toEqual([NAMES[0]]);
    expect(await tableExists('RunnerProbe')).toBe(true);
    expect(await recorded(NAMES[0])).toBe(1);

    const second = await applyPendingMigrations(quiet, dir);
    expect(second.applied).toEqual([]);
    expect(await recorded(NAMES[0])).toBe(1);
  });

  it('rolls a failing migration back completely and does not record it', async () => {
    write(NAMES[1], `CREATE TABLE "RunnerFail" ("id" TEXT);\nSELECT * FROM "no_such_table";`);
    const result = await applyPendingMigrations(quiet, dir);
    expect(result.failed?.name).toBe(NAMES[1]);
    expect(await tableExists('RunnerFail')).toBe(false);
    expect(await recorded(NAMES[1])).toBe(0);
    rmSync(join(dir, NAMES[1]), { recursive: true, force: true });
  });

  it('never applies a missing migration older than the newest applied one', async () => {
    write(NAMES[2], `CREATE TABLE "RunnerOld" ("id" TEXT);`);
    const result = await applyPendingMigrations(quiet, dir);
    expect(result.skippedOlder).toContain(NAMES[2]);
    expect(await tableExists('RunnerOld')).toBe(false);
  });

  it('runs against the real migrations folder without changing an up-to-date database', async () => {
    const result = await applyPendingMigrations(quiet);
    expect(result.failed).toBeNull();
    expect(result.applied).toEqual([]);
  });
});

describe('production catch-up', () => {
  it('applies the migrations production is missing, even over a partly drifted schema', async () => {
    const pending = [
      '20261102130000_card_games',
      '20261105120000_blackjack_highway_draws',
      '20261109120000_promo_rank_bonuses',
      '20261130120000_beaver_dam',
      '20270101120000_tournaments',
      '20270101180000_safer_play',
      '20270102120000_bonuses_and_hidden_games',
    ];
    // Production's state: these were never recorded. (Here the objects exist,
    // which is the harder, drifted case: every statement must tolerate that.)
    // Drop the runner probes above so they are not "newer" than these.
    await prisma.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name LIKE '9999%'`;
    for (const name of pending) {
      await prisma.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name = ${name}`;
    }

    const result = await applyPendingMigrations(quiet);
    expect(result.failed).toBeNull();
    expect(result.applied).toEqual(pending);
    for (const name of pending) expect(await recorded(name)).toBe(1);

    const values = await prisma.$queryRaw<Array<{ v: string }>>`
      SELECT unnest(enum_range(NULL::"GameType"))::text AS v`;
    for (const v of ['DRAGON_TIGER', 'THREE_CARD_POKER', 'CARD_FLIP', 'BLACKJACK', 'BEAVER_DAM']) {
      expect(values.map((r) => r.v)).toContain(v);
    }
  });
});

describe('the migrations production is missing are safe to re-run', () => {
  for (const name of [
    '20261102130000_card_games',
    '20261105120000_blackjack_highway_draws',
    '20261109120000_promo_rank_bonuses',
    '20270101120000_tournaments',
    '20270101180000_safer_play',
    '20270102120000_bonuses_and_hidden_games',
  ]) {
    it(`${name} re-applies cleanly on a database that already has it`, async () => {
      const sql = readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8');
      const rolledBack = new Error('rollback');
      await expect(
        prisma.$transaction(async (tx) => {
          for (const statement of splitStatements(sql)) await tx.$executeRawUnsafe(statement);
          throw rolledBack;
        })
      ).rejects.toBe(rolledBack);
    });
  }
});
