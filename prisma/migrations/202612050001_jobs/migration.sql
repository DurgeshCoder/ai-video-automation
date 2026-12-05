CREATE TABLE "VideoJob" (
 "id" UUID PRIMARY KEY, "idempotencyKey" TEXT NOT NULL UNIQUE, "requestHash" TEXT NOT NULL,
 "request" JSONB NOT NULL, "status" TEXT NOT NULL DEFAULT 'queued', "stage" TEXT NOT NULL DEFAULT 'generating',
 "phase" TEXT NOT NULL DEFAULT 'preview', "revision" INTEGER NOT NULL DEFAULT 1,
 "attempt" INTEGER NOT NULL DEFAULT 1, "dispatchPending" BOOLEAN NOT NULL DEFAULT true,
 "generationDir" TEXT, "previewPath" TEXT, "previewSha256" TEXT, "approvedPreviewSha256" TEXT,
 "videoPath" TEXT, "videoSha256" TEXT, "errorCode" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "VideoJob_dispatchPending_status_idx" ON "VideoJob"("dispatchPending", "status");
