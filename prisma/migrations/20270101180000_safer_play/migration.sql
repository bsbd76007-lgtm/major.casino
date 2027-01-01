-- Deposit limits and self-exclusion. Idempotent: safe on a drifted database.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "selfExcludedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "selfExcludedUntil" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "DepositLimit" (
  "userId" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "amount" DECIMAL(18,8),
  "pendingAmount" DECIMAL(18,8),
  "pendingAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DepositLimit_pkey" PRIMARY KEY ("userId", "period")
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DepositLimit_userId_fkey') THEN
    ALTER TABLE "DepositLimit" ADD CONSTRAINT "DepositLimit_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
