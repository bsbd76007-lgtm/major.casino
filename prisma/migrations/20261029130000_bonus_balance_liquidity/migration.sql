-- Deposit-bonus money is kept apart from withdrawable cash.
ALTER TABLE "Wallet" ADD COLUMN "bonusBalance" DECIMAL(18,8) NOT NULL DEFAULT 0;

-- The bonus-funded share of a bet, and the bonus-bound share of a win.
ALTER TABLE "Transaction" ADD COLUMN "bonusAmount" DECIMAL(18,8) NOT NULL DEFAULT 0;

-- Operator cash reserve, for the admin liquidity view.
ALTER TABLE "PlatformConfig" ADD COLUMN "cashReserve" DECIMAL(18,8) NOT NULL DEFAULT 0;
ALTER TABLE "PlatformConfig" ADD COLUMN "cashReserveAt" TIMESTAMP(3);
