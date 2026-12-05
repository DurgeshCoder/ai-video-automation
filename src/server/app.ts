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
import { realpath, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { StoryboardSchema } from "../domain/storyboard";
import { validateLayoutBounds } from "../domain/layout";
import { SeoSchema, estimateSeconds } from "../generation/contracts";
import { archiveJob } from "./integrations/storage";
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
        data: {
          idempotencyKey: key,
          requestHash: hash,
          request: resolved,
          phase: request.reviewScript ? "script" : "preview",
        },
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
  app.get("/v1/jobs/:id/storyboard", async (req, res) => {
    const id = JobId.parse(req.params.id);
    const job = await db.videoJob.findUnique({ where: { id } });
    if (!job || ["deleted", "deleting"].includes(job.status) || !job.generationDir) {
      res.status(404).json({ error: "storyboard_not_found" });
      return;
    }
    const root = await realpath("output");
    const genDir = await realpath(job.generationDir);
    if (!genDir.startsWith(root + path.sep))
      throw new Error("Unsafe generation directory");
    const [storyboardRaw, seoRaw, reviewRaw] = await Promise.all([
      readFile(path.join(genDir, "storyboard.json"), "utf8"),
      readFile(path.join(genDir, "seo.json"), "utf8").catch(() => "null"),
      readFile(path.join(genDir, "review.json"), "utf8").catch(() => "null"),
    ]);
    res.json({
      storyboard: StoryboardSchema.parse(JSON.parse(storyboardRaw)),
      seo: JSON.parse(seoRaw),
      review: JSON.parse(reviewRaw),
      editable: [
        "awaiting_script_approval",
        "awaiting_audio_approval",
        "failed",
      ].includes(job.status),
    });
  });
  app.put("/v1/jobs/:id/storyboard", async (req, res) => {
    const id = JobId.parse(req.params.id);
    const job = await db.videoJob.findUnique({ where: { id } });
    if (!job || ["deleted", "deleting"].includes(job.status) || !job.generationDir) {
      res.status(404).json({ error: "storyboard_not_found" });
      return;
    }
    if (
      ![
        "awaiting_script_approval",
        "awaiting_audio_approval",
        "failed",
      ].includes(job.status)
    ) {
      res.status(409).json({ error: "storyboard_edit_conflict" });
      return;
    }
    const payload = z
      .strictObject({
        storyboard: StoryboardSchema,
        seo: SeoSchema.optional(),
      })
      .parse(req.body);
    const jobReq = JobRequestSchema.parse(job.request);
    try {
      validateLayoutBounds(payload.storyboard, jobReq.generation.format);
    } catch {
      res.status(400).json({ error: "layout_overflow" });
      return;
    }
    const root = await realpath("output");
    const genDir = await realpath(job.generationDir);
    if (!genDir.startsWith(root + path.sep))
      throw new Error("Unsafe generation directory");
    const writeJson = async (file: string, data: unknown) => {
      const target = path.join(genDir, file);
      await writeFile(target + ".tmp", JSON.stringify(data, null, 2) + "\n");
      await rename(target + ".tmp", target);
    };
    await writeJson("storyboard.json", payload.storyboard);
    if (payload.seo) await writeJson("seo.json", payload.seo);
    const estimated = estimateSeconds(payload.storyboard);
    let reviewData: Record<string, unknown> = {
      status: "required",
      publishApproved: false,
      estimatedSeconds: estimated,
    };
    try {
      const existingReview = JSON.parse(
        await readFile(path.join(genDir, "review.json"), "utf8"),
      );
      reviewData = { ...existingReview, estimatedSeconds: estimated };
    } catch {
      /* no existing review file */
    }
    await writeJson("review.json", reviewData);
    await archiveJob(id, path.resolve("output/jobs", id));
    const resetToPreview = job.status === "awaiting_audio_approval";
    const updated = await db.videoJob.updateMany({
      where: { id, revision: job.revision, status: job.status },
      data: resetToPreview
        ? {
            status: "queued",
            stage: "previewing",
            phase: "preview",
            previewPath: null,
            previewSha256: null,
            approvedPreviewSha256: null,
            dispatchPending: true,
            revision: { increment: 1 },
          }
        : { revision: { increment: 1 } },
    });
    if (!updated.count) {
      res.status(409).json({ error: "storyboard_edit_conflict" });
      return;
    }
    if (resetToPreview) void dispatch().catch(() => {});
    const freshJob = await db.videoJob.findUniqueOrThrow({ where: { id } });
    res.json({
      storyboard: payload.storyboard,
      seo: payload.seo ?? null,
      review: reviewData,
      job: publicJob(
        freshJob,
        await db.publication.findUnique({ where: { jobId: id } }),
      ),
    });
  });
  app.post("/v1/jobs/:id/approve-script", async (req, res) => {
    const id = JobId.parse(req.params.id);
    z.strictObject({}).parse(req.body);
    const result = await db.videoJob.updateMany({
      where: { id, status: "awaiting_script_approval" },
      data: {
        status: "queued",
        stage: "previewing",
        phase: "preview",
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
