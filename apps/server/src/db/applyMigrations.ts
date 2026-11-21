import { createHash, randomUUID } from 'crypto';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import type { FastifyBaseLogger } from 'fastify';

import { prisma } from '../config/prisma';

/**
 * Applies pending Prisma migrations when the server starts.
 *
 * Production had no step that ran `prisma migrate deploy`, so new migrations
 * reached the code but never the database (card games failed for weeks on a
 * missing GameType value). This runner closes that gap without depending on
 * the Prisma CLI being installed at runtime:
 *
 * - It reads `prisma/migrations/<name>/migration.sql` and Prisma's own
 *   `_prisma_migrations` table, and records each migration exactly as
 *   `prisma migrate deploy` would (same SHA-256 checksum), so the CLI and this
 *   runner stay interchangeable.
 * - Each migration runs in its own transaction under a Postgres advisory
 *   lock, so two instances booting together cannot both apply it.
 * - It only applies migrations newer than the newest one already applied. A
 *   missing *older* migration means drift (the database was changed another
 *   way); it is logged, not guessed at.
 * - A failure rolls that migration back, stops the run and is logged; the
 *   server still starts, so a bad migration cannot take the site down.
 *
 * Migration SQL comes from the repository, never from a request, which is
 * why executing it with $executeRawUnsafe is acceptable here.
 */
export const MIGRATIONS_DIR = resolve(__dirname, '../../../../prisma/migrations');
const LOCK_KEY = 0x6d616a6f; // "majo"

export interface MigrationRunResult {
  applied: string[];
  skippedOlder: string[];
  failed: { name: string; error: string } | null;
}

/** Splits a migration into statements, keeping $$-quoted blocks and strings intact. */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let current = '';
  let i = 0;
  let dollar: string | null = null;
  let quote: "'" | '"' | null = null;
  while (i < sql.length) {
    const ch = sql[i];
    if (!dollar && !quote && ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end + 1;
      continue;
    }
    if (!quote && ch === '$') {
      const m = /^\$[A-Za-z0-9_]*\$/.exec(sql.slice(i));
      if (m) {
        if (dollar === null) dollar = m[0];
        else if (dollar === m[0]) dollar = null;
        current += m[0];
        i += m[0].length;
        continue;
      }
    }
    if (!dollar && (ch === "'" || ch === '"')) {
      if (quote === null) quote = ch;
      else if (quote === ch) quote = null;
    }
    if (!dollar && !quote && ch === ';') {
      if (current.trim()) out.push(current.trim());
      current = '';
      i += 1;
      continue;
    }
    current += ch;
    i += 1;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

export async function applyPendingMigrations(
  log: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>,
  dir = MIGRATIONS_DIR
): Promise<MigrationRunResult> {
  const result: MigrationRunResult = { applied: [], skippedOlder: [], failed: null };
  if (!existsSync(dir)) {
    log.warn({ dir }, 'migrations folder not found; skipping automatic migrations');
    return result;
  }

  const [table] = await prisma.$queryRaw<Array<{ exists: boolean }>>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists`;
  if (!table?.exists) {
    log.warn('no _prisma_migrations table; run `prisma migrate deploy` once to initialise it');
    return result;
  }

  const rows = await prisma.$queryRaw<Array<{ migration_name: string }>>`
    SELECT migration_name FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const done = new Set(rows.map((r) => r.migration_name));
  const newestApplied = [...done].sort().at(-1) ?? '';

  const names = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'migration.sql')))
    .map((e) => e.name)
    .sort();

  for (const name of names) {
    if (done.has(name)) continue;
    if (name < newestApplied) {
      result.skippedOlder.push(name);
      log.warn({ migration: name }, 'older migration was never applied; not applying it automatically (drift)');
      continue;
    }
    const sql = readFileSync(join(dir, name, 'migration.sql'), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    try {
      const appliedNow = await prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
          const [already] = await tx.$queryRaw<Array<{ n: number }>>`
            SELECT count(*)::int AS n FROM "_prisma_migrations"
            WHERE migration_name = ${name} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
          if (already && already.n > 0) return false;
          for (const statement of splitStatements(sql)) {
            await tx.$executeRawUnsafe(statement);
          }
          await tx.$executeRaw`
            INSERT INTO "_prisma_migrations"
              (id, checksum, finished_at, migration_name, started_at, applied_steps_count)
            VALUES (${randomUUID()}, ${checksum}, now(), ${name}, now(), 1)`;
          return true;
        },
        { timeout: 120_000, maxWait: 30_000 }
      );
      if (appliedNow) {
        result.applied.push(name);
        log.info({ migration: name }, 'migration applied');
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      result.failed = { name, error };
      log.error({ migration: name, err }, 'migration failed and was rolled back; later migrations were not attempted');
      break;
    }
  }
  return result;
}
