-- AlterEnum
ALTER TYPE "GameType" ADD VALUE 'BLACKJACK';
ALTER TYPE "GameType" ADD VALUE 'HIGHWAY';

-- CreateTable
CREATE TABLE "PromotionDraw" (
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
CREATE TABLE "PromotionWinner" (
    "id" TEXT NOT NULL,
    "drawId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "prize" TEXT NOT NULL,

    CONSTRAINT "PromotionWinner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PromotionDraw_drawnAt_idx" ON "PromotionDraw"("drawnAt");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionWinner_drawId_place_key" ON "PromotionWinner"("drawId", "place");

-- CreateIndex
CREATE INDEX "PromotionWinner_userId_idx" ON "PromotionWinner"("userId");

-- AddForeignKey
ALTER TABLE "PromotionWinner" ADD CONSTRAINT "PromotionWinner_drawId_fkey" FOREIGN KEY ("drawId") REFERENCES "PromotionDraw"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionWinner" ADD CONSTRAINT "PromotionWinner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
