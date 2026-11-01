-- AlterEnum
ALTER TYPE "TransactionType" ADD VALUE 'USERNAME_PURCHASE';

-- CreateTable
CREATE TABLE "ReservedUsername" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "price" DECIMAL(18,8) NOT NULL,
    "transactionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReservedUsername_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReservedUsername_name_key" ON "ReservedUsername"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ReservedUsername_transactionId_key" ON "ReservedUsername"("transactionId");

-- CreateIndex
CREATE INDEX "ReservedUsername_userId_idx" ON "ReservedUsername"("userId");

-- AddForeignKey
ALTER TABLE "ReservedUsername" ADD CONSTRAINT "ReservedUsername_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
