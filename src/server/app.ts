import { matchesJobRequestHash } from "./request-hash";
import { publicationRouter } from "./integrations/publications";
import { youtubeRouter, oauthRouter } from "./integrations/youtube-oauth";
import { accountsRouter } from "./integrations/accounts";
import { mediaRouter } from "./integrations/media";
import { streamObject } from "./integrations/object-response";
import { storageEnabled } from "./integrations/storage";
import { deleteJob } from "./delete-job";
import { assetsRouter } from "./admin/assets";
import { brandsRouter, resolveSelection, SelectionError } from "./admin/brands";
import express from "express";
import { timingSafeEqual, createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import {
  JobRequestSchema,
  JobId,
  IdempotencyKey,
  ApprovalSchema,
  stableJson,
} from "./contracts";
import { db, queue, dispatch } from "./runtime";
import { publicJob } from "./presenter";
import { adminRouter } from "./admin/routes";
export function createApp(token: string) {
  if (token.length < 24)
    throw new Error("API_TOKEN must contain at least 24 characters");
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      await queue.getJobCounts();
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.use(oauthRouter);
  app.use("/v1", (req, res, next) => {
    const given = Buffer.from(req.headers.authorization ?? "");
    const expected = Buffer.from(`Bearer ${token}`);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    next();
  });
  app.use("/v1", assetsRouter);
  app.use("/v1", mediaRouter);
  app.use(express.json({ limit: "64kb" }));
  app.use("/v1", adminRouter);
  app.use("/v1", brandsRouter);
  app.use("/v1", accountsRouter);
  app.use("/v1", youtubeRouter);
  app.use("/v1", publicationRouter);
  app.post("/v1/jobs", async (req, res) => {
    const request = JobRequestSchema.parse(req.body);
    const key = IdempotencyKey.parse(req.header("Idempotency-Key"));
    if (
      process.env.ALLOW_LIVE_PROVIDERS !== "true" &&
      (request.storyboardProvider === "openai" ||
        request.speechProvider === "elevenlabs")
    ) {
      res.status(400).json({ error: "live_providers_disabled" });
      return;
    }
    const hash = createHash("sha256").update(stableJson(request)).digest("hex");
    let job;
    const existing = await db.videoJob.findUnique({
      where: { idempotencyKey: key },
    });
    if (existing) {
      if (["deleted", "deleting"].includes(existing.status)) {
        res.status(410).json({ error: "job_deleted" });
        return;
      }
      const matches = matchesJobRequestHash(
        existing.requestHash,
        request,
        req.body?.config?.motion?.diagramStyle === undefined,
      );
      res.status(matches ? 202 : 409).json(
        matches
          ? publicJob(
              existing,
              await db.publication.findUnique({
                where: { jobId: existing.id },
              }),
            )
          : { error: "idempotency_conflict" },
      );
      return;
    }
    const resolved = await resolveSelection(request);
    try {
      job = await db.videoJob.create({
        data: { idempotencyKey: key, requestHash: hash, request: resolved },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
      job = await db.videoJob.findUniqueOrThrow({
        where: { idempotencyKey: key },
      });
    }
    if (["deleted", "deleting"].includes(job.status)) {
      res.status(410).json({ error: "job_deleted" });
      return;
    }
    if (
      !matchesJobRequestHash(
        job.requestHash,
        request,
        req.body?.config?.motion?.diagramStyle === undefined,
      )
    ) {
      res.status(409).json({ error: "idempotency_conflict" });
      return;
    }
    void dispatch().catch(() => {});
    res
      .status(202)
      .json(
        publicJob(
          job,
          await db.publication.findUnique({ where: { jobId: job.id } }),
        ),
      );
  });
  app.delete("/v1/jobs/:id", async (req, res) => {
    const result = await deleteJob(JobId.parse(req.params.id));
    if (result.status === 204) res.status(204).end();
    else res.status(result.status).json({ error: result.error });
  });
  app.get("/v1/jobs/:id", async (req, res) => {
    const job = await db.videoJob.findUnique({
      where: { id: JobId.parse(req.params.id) },
    });
    if (!job || job.status === "deleted") {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json(
      publicJob(
        job,
        await db.publication.findUnique({ where: { jobId: job.id } }),
      ),
    );
  });
  app.post("/v1/jobs/:id/approve-audio", async (req, res) => {
    const id = JobId.parse(req.params.id),
      approval = ApprovalSchema.parse(req.body);
    const result = await db.videoJob.updateMany({
      where: {
        id,
        status: "awaiting_audio_approval",
        previewSha256: approval.previewSha256,
      },
      data: {
        status: "queued",
        stage: "speech",
        phase: "render",
        approvedPreviewSha256: approval.previewSha256,
        dispatchPending: true,
        revision: { increment: 1 },
      },
    });
    if (!result.count) {
      res.status(409).json({ error: "approval_conflict" });
      return;
    }
    void dispatch().catch(() => {});
    res
      .status(202)
      .json(publicJob(await db.videoJob.findUniqueOrThrow({ where: { id } })));
  });
  app.post("/v1/jobs/:id/retry", async (req, res) => {
    const id = JobId.parse(req.params.id);
    z.strictObject({}).parse(req.body);
    const result = await db.videoJob.updateMany({
      where: { id, status: "failed", attempt: { lt: 3 } },
      data: {
        status: "queued",
        errorCode: null,
        dispatchPending: true,
        revision: { increment: 1 },
        attempt: { increment: 1 },
      },
    });
    if (!result.count) {
      res.status(409).json({ error: "retry_conflict" });
      return;
    }
    void dispatch().catch(() => {});
    res
      .status(202)
      .json(publicJob(await db.videoJob.findUniqueOrThrow({ where: { id } })));
  });
  app.get("/v1/jobs/:id/artifacts/:kind", async (req, res) => {
    const id = JobId.parse(req.params.id),
      kind = z.enum(["preview", "video"]).parse(req.params.kind);
    const job = await db.videoJob.findUnique({ where: { id } });
    const file =
      !job || ["deleting", "deleted"].includes(job.status)
        ? null
        : kind === "preview"
          ? job?.previewPath
          : job?.status === "completed"
            ? job.videoPath
            : null;
    if (!file) {
      res.status(404).json({ error: "artifact_not_found" });
      return;
    }
    if (storageEnabled()) {
      try {
        await streamObject(
          "jobs/" + id + "/" + (kind === "video" ? "video.mp4" : "preview.wav"),
          req,
          res,
          kind === "video" ? "video/mp4" : "audio/wav",
        );
        return;
      } catch (e) {
        if (
          !["NoSuchKey", "NotFound"].includes(
            (e as { code?: string }).code ?? "",
          )
        )
          throw e;
      }
    }
    const root = await realpath("output");
    const full = await realpath(file);
    if (!full.startsWith(root + path.sep)) throw new Error("Unsafe artifact");
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(full);
  });
  app.use(express.static(path.resolve("dist/dashboard")));
  app.get(
    [
      "/videos",
      "/profiles",
      "/settings",
      "/templates",
      "/integrations",
      "/automations",
      "/brand",
      "/resources",
    ],
    (_req, res) => {
      res.sendFile(path.resolve("dist/dashboard/index.html"));
    },
  );
  app.use((_req, res) => {
    res.status(404).json({ error: "not_found" });
  });
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const status =
        error instanceof z.ZodError || error instanceof SelectionError
          ? 400
          : (error as { status?: number }).status === 413
            ? 413
            : (error as { type?: string }).type === "entity.parse.failed"
              ? 400
              : 503;
      res.status(status).json({
        error:
          status === 400
            ? error instanceof SelectionError
              ? error.message
              : "invalid_request"
            : status === 413
              ? "body_too_large"
              : "service_unavailable",
      });
    },
  );
  return app;
}
