-- AlterTable (idempotent)
ALTER TABLE "PromoCode" ADD COLUMN IF NOT EXISTS "rankBonuses" JSONB NOT NULL DEFAULT '{}';
