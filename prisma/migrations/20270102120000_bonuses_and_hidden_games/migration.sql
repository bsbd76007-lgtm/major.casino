-- The bonuses page and the list of games move under admin control.
-- Idempotent: existing rows are never overwritten.
CREATE TABLE IF NOT EXISTS "Bonus" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "deposit" INTEGER,
  "nameEn" TEXT NOT NULL DEFAULT '',
  "nameRu" TEXT NOT NULL DEFAULT '',
  "textEn" TEXT NOT NULL DEFAULT '',
  "textRu" TEXT NOT NULL DEFAULT '',
  "rate" DECIMAL(9,4),
  "cap" DECIMAL(18,8),
  "link" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "image" BYTEA,
  "imageAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Bonus_pkey" PRIMARY KEY ("id")
);

-- The bonuses that were constants in the code, at the same values. Only into an
-- empty table: re-running this must not bring back one an admin has removed.
INSERT INTO "Bonus" ("id", "kind", "deposit", "rate", "cap", "createdAt")
SELECT * FROM (VALUES
  ('deposit-1', 'deposit', 1, 1.5, 100, TIMESTAMP '2026-01-01 00:00:01'),
  ('deposit-2', 'deposit', 2, 0.05, 100, TIMESTAMP '2026-01-01 00:00:02'),
  ('deposit-3', 'deposit', 3, 0.03, 100, TIMESTAMP '2026-01-01 00:00:03'),
  ('friday', 'friday', NULL, 0.10, 500, TIMESTAMP '2026-01-01 00:00:04')
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM "Bonus");

CREATE UNIQUE INDEX IF NOT EXISTS "Bonus_deposit_key" ON "Bonus"("deposit");

-- A row here takes the game off the site and refuses new bets on it.
CREATE TABLE IF NOT EXISTS "HiddenGame" (
  "gameType" "GameType" NOT NULL,
  "hiddenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HiddenGame_pkey" PRIMARY KEY ("gameType")
);
