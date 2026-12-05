CREATE TABLE "StudioSettings" ("id" TEXT PRIMARY KEY, "value" JSONB NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL);
CREATE TABLE "Automation" (
 "id" UUID PRIMARY KEY, "name" TEXT NOT NULL, "topics" JSONB NOT NULL, "request" JSONB NOT NULL,
 "intervalMinutes" INTEGER NOT NULL, "enabled" BOOLEAN NOT NULL DEFAULT false,
 "nextRunAt" TIMESTAMP(3), "lastRunAt" TIMESTAMP(3), "lastJobId" TEXT, "lastError" TEXT,
 "runCount" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Automation_enabled_nextRunAt_idx" ON "Automation"("enabled", "nextRunAt");
