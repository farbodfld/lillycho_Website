-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('SENT', 'NOT_SENT', 'FAILED');

-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'MOCK';

-- CreateTable
CREATE TABLE "message" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipient" TEXT,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL,
    "orderId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mock_bank_payment" (
    "authority" TEXT NOT NULL,
    "amountToman" INTEGER NOT NULL,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "silentUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mock_bank_payment_pkey" PRIMARY KEY ("authority")
);

-- CreateIndex
CREATE INDEX "message_createdAt_idx" ON "message"("createdAt");

-- CreateIndex
CREATE INDEX "message_orderId_idx" ON "message"("orderId");

-- AddForeignKey
ALTER TABLE "message" ADD CONSTRAINT "message_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The same rule as every other table: only the site's own connection reads these.
ALTER TABLE "message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mock_bank_payment" ENABLE ROW LEVEL SECURITY;
