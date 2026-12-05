import { resolveSelection } from "./brands";
import { JobRequestSchema } from "../contracts";
import { Router } from "express";
import { db } from "../runtime";
import { JobId, IdempotencyKey } from "../contracts";
import { publicJob } from "../presenter";
import {
  SettingsSchema,
  AutomationSchema,
  ListQuery,
  isLive,
} from "./contracts";
import { runAutomation } from "./scheduler";
import { VideoConfigSchema } from "../../domain/config";
export const adminRouter = Router();
adminRouter.get("/jobs", async (req, res) => {
  const q = ListQuery.parse(req.query);
  const where = q.status
    ? { status: q.status }
    : { status: { not: "deleted" } };
  const [items, total] = await db.$transaction([
    db.videoJob.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: q.limit,
      skip: q.offset,
    }),
    db.videoJob.count({ where }),
  ]);
  const publications = await db.publication.findMany({
    where: { jobId: { in: items.map((j) => j.id) } },
  });
  res.json({
    items: items.map((j) =>
      publicJob(
        j,
        publications.find((p) => p.jobId === j.id),
      ),
    ),
    total,
  });
});
adminRouter.get("/overview", async (_req, res) => {
  const [groups, automations] = await Promise.all([
    db.videoJob.groupBy({
      by: ["status"],
      where: { status: { not: "deleted" } },
      _count: true,
    }),
    db.automation.count({ where: { enabled: true } }),
  ]);
  res.json({
    counts: Object.fromEntries(groups.map((g) => [g.status, g._count])),
    activeAutomations: automations,
  });
});
adminRouter.get("/settings", async (_req, res) => {
  const row = await db.studioSettings.findUnique({ where: { id: "default" } });
  res.json(
    row
      ? SettingsSchema.parse(row.value)
      : SettingsSchema.parse({
          generation: { topic: "How Redis Caching Works" },
          config: VideoConfigSchema.parse({
            brand: { channelName: "Learn Code With Durgesh" },
          }),
        }),
  );
});
adminRouter.put("/settings", async (req, res) => {
  const value = SettingsSchema.parse(req.body);
  const row = await db.studioSettings.upsert({
    where: { id: "default" },
    create: { id: "default", value },
    update: { value },
  });
  res.json(row.value);
});
adminRouter.get("/integrations", (_req, res) => {
  res.json({
    liveEnabled: process.env.ALLOW_LIVE_PROVIDERS === "true",
    openai: {
      configured: !!process.env.OPENAI_API_KEY?.trim(),
      model: process.env.OPENAI_MODEL ?? "",
    },
    elevenlabs: {
      configured: !!process.env.ELEVENLABS_API_KEY?.trim(),
      voiceId: process.env.ELEVENLABS_VOICE_ID ?? "",
      model: process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2",
    },
    publishing: process.env.ALLOW_YOUTUBE_PUBLISHING === "true",
    music: process.env.STORAGE_DRIVER === "minio",
  });
});
adminRouter.get("/automations", async (_req, res) => {
  res.json({
    items: await db.automation.findMany({ orderBy: { createdAt: "desc" } }),
  });
});
adminRouter.post("/automations", async (req, res) => {
  const data = AutomationSchema.parse(req.body);
  if (
    data.enabled &&
    isLive(data.request) &&
    process.env.ALLOW_LIVE_PROVIDERS !== "true"
  ) {
    res.status(400).json({ error: "live_providers_disabled" });
    return;
  }
  data.request = await resolveSelection(data.request);
  const row = await db.automation.create({
    data: {
      ...data,
      nextRunAt: data.enabled
        ? new Date(Date.now() + data.intervalMinutes * 60000)
        : null,
    },
  });
  res.status(201).json(row);
});
adminRouter.put("/automations/:id", async (req, res) => {
  const id = JobId.parse(req.params.id),
    data = AutomationSchema.parse(req.body);
  if (
    data.enabled &&
    isLive(data.request) &&
    process.env.ALLOW_LIVE_PROVIDERS !== "true"
  ) {
    res.status(400).json({ error: "live_providers_disabled" });
    return;
  }
  const previous = await db.automation.findUnique({ where: { id } });
  if (!previous) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  data.request = await resolveSelection(
    data.request,
    JobRequestSchema.parse(previous.request),
  );
  res.json(
    await db.automation.update({
      where: { id },
      data: {
        ...data,
        lastError: null,
        nextRunAt: data.enabled
          ? new Date(Date.now() + data.intervalMinutes * 60000)
          : null,
      },
    }),
  );
});
adminRouter.delete("/automations/:id", async (req, res) => {
  const result = await db.automation.deleteMany({
    where: { id: JobId.parse(req.params.id) },
  });
  if (!result.count) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.status(204).end();
});
adminRouter.post("/automations/:id/run", async (req, res) => {
  const id = JobId.parse(req.params.id),
    key = IdempotencyKey.parse(req.header("Idempotency-Key"));
  if (!(await db.automation.findUnique({ where: { id } }))) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  try {
    const job = await runAutomation(id, undefined, key);
    if (!job) {
      res.status(409).json({ error: "automation_busy" });
      return;
    }
    res.status(202).json(publicJob(job));
  } catch (e) {
    if (e instanceof Error && e.message === "live_providers_disabled") {
      res.status(400).json({ error: "live_providers_disabled" });
      return;
    }
    throw e;
  }
});
