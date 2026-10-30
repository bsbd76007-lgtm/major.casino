-- AlterTable
ALTER TABLE "User" ALTER COLUMN "revSharePercentage" SET DEFAULT 50.00;


-- Move accounts still on the old 10% default to the new 50%. A custom cut an
-- admin set (anything other than exactly 10) is left as it is.
UPDATE "User" SET "revSharePercentage" = 50.00 WHERE "revSharePercentage" = 10.00;
