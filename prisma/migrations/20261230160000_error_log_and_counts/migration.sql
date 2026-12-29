-- What went wrong on the server, one row per kind of error.
CREATE TABLE "error_log" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "error_log_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "error_log_fingerprint_key" ON "error_log"("fingerprint");
CREATE INDEX "error_log_lastAt_idx" ON "error_log"("lastAt");

-- How often something happened on a day. Nothing about who did it.
CREATE TABLE "daily_count" (
    "day" DATE NOT NULL,
    "event" TEXT NOT NULL,
    "slug" TEXT NOT NULL DEFAULT '',
    "count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "daily_count_pkey" PRIMARY KEY ("day","event","slug")
);

-- Nothing but the server's own connection may read or write these.
ALTER TABLE "error_log" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "daily_count" ENABLE ROW LEVEL SECURITY;
