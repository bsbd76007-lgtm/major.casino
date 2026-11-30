-- Beaver Dam: its GameType, and the per-bet idempotency key on GameSession.
-- Idempotent throughout: it may land on a database that drifted.
ALTER TYPE "GameType" ADD VALUE IF NOT EXISTS 'BEAVER_DAM';

ALTER TABLE "GameSession" ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

-- NULLs never collide, so every existing row (and every bet sent without a
-- key) is unaffected; only a repeated (userId, key) pair is refused.
CREATE UNIQUE INDEX IF NOT EXISTS "GameSession_userId_idempotencyKey_key"
  ON "GameSession"("userId", "idempotencyKey");
