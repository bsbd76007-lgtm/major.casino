-- CreateTable
CREATE TABLE "MessengerKey" (
    "userId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessengerKey_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "MessengerMessage" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "senderKey" TEXT NOT NULL,
    "recipientKey" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessengerMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MessengerKey_handle_key" ON "MessengerKey"("handle");

-- CreateIndex
CREATE INDEX "MessengerMessage_recipientId_createdAt_idx" ON "MessengerMessage"("recipientId", "createdAt");

-- CreateIndex
CREATE INDEX "MessengerMessage_senderId_createdAt_idx" ON "MessengerMessage"("senderId", "createdAt");

-- CreateIndex
CREATE INDEX "MessengerMessage_expiresAt_idx" ON "MessengerMessage"("expiresAt");

-- AddForeignKey
ALTER TABLE "MessengerKey" ADD CONSTRAINT "MessengerKey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessengerMessage" ADD CONSTRAINT "MessengerMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessengerMessage" ADD CONSTRAINT "MessengerMessage_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
