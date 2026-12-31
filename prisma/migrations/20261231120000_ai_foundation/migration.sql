-- Conversations with the AI, the changes it proposes, and two facts about an order.
-- Only additions: nothing that exists is changed or removed.

-- CreateEnum
CREATE TYPE "OrderOrigin" AS ENUM ('SITE', 'MANUAL');

-- CreateEnum
CREATE TYPE "AiSide" AS ENUM ('WINDOW', 'OWNER');

-- CreateEnum
CREATE TYPE "AiRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('WAITING', 'DONE', 'DECLINED', 'STALE', 'UNDONE');

-- AlterTable
ALTER TABLE "order" ADD COLUMN     "origin" "OrderOrigin" NOT NULL DEFAULT 'SITE',
ADD COLUMN     "readyBy" DATE;

-- CreateTable
CREATE TABLE "ai_conversation" (
    "id" TEXT NOT NULL,
    "side" "AiSide" NOT NULL,
    "token" TEXT,
    "userId" TEXT,
    "codes" JSONB NOT NULL DEFAULT '{}',
    "busyUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_message" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" "AiRole" NOT NULL,
    "text" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_proposal" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT,
    "kind" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "status" "ProposalStatus" NOT NULL DEFAULT 'WAITING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_proposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_conversation_token_key" ON "ai_conversation"("token");

-- CreateIndex
CREATE INDEX "ai_conversation_userId_idx" ON "ai_conversation"("userId");

-- CreateIndex
CREATE INDEX "ai_conversation_updatedAt_idx" ON "ai_conversation"("updatedAt");

-- CreateIndex
CREATE INDEX "ai_message_conversationId_createdAt_idx" ON "ai_message"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_message_createdAt_idx" ON "ai_message"("createdAt");

-- CreateIndex
CREATE INDEX "ai_proposal_conversationId_idx" ON "ai_proposal"("conversationId");

-- CreateIndex
CREATE INDEX "ai_proposal_status_createdAt_idx" ON "ai_proposal"("status", "createdAt");

-- CreateIndex
CREATE INDEX "order_readyBy_idx" ON "order"("readyBy");

-- AddForeignKey
ALTER TABLE "ai_conversation" ADD CONSTRAINT "ai_conversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_message" ADD CONSTRAINT "ai_message_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ai_conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_proposal" ADD CONSTRAINT "ai_proposal_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ai_conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Nothing but the server's own connection may read or write these.
ALTER TABLE "ai_conversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_proposal" ENABLE ROW LEVEL SECURITY;
