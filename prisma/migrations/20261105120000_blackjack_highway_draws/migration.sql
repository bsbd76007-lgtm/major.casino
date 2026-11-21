-- Idempotent: every statement tolerates objects that already exist, so the
-- migration applies cleanly to a database that drifted from the migrations.

-- AlterEnum
ALTER TYPE "GameType" ADD VALUE IF NOT EXISTS 'BLACKJACK';
ALTER TYPE "GameType" ADD VALUE IF NOT EXISTS 'HIGHWAY';

-- CreateTable
CREATE TABLE IF NOT EXISTS "PromotionDraw" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "drawnAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "wagerPerTicket" INTEGER NOT NULL,
    "ticketsInDraw" INTEGER NOT NULL,

    CONSTRAINT "PromotionDraw_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PromotionWinner" (
    "id" TEXT NOT NULL,
    "drawId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "prize" TEXT NOT NULL,

    CONSTRAINT "PromotionWinner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PromotionDraw_drawnAt_idx" ON "PromotionDraw"("drawnAt");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PromotionWinner_drawId_place_key" ON "PromotionWinner"("drawId", "place");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PromotionWinner_userId_idx" ON "PromotionWinner"("userId");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionWinner_drawId_fkey') THEN
    ALTER TABLE "PromotionWinner" ADD CONSTRAINT "PromotionWinner_drawId_fkey" FOREIGN KEY ("drawId") REFERENCES "PromotionDraw"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PromotionWinner_userId_fkey') THEN
    ALTER TABLE "PromotionWinner" ADD CONSTRAINT "PromotionWinner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
