import { createHash, randomUUID } from "node:crypto";
import { db } from "../runtime";
import { stableJson, JobRequestSchema } from "../contracts";
import { isLive } from "./contracts";
export async function runAutomation(
  id: string,
  occurrence?: Date,
  key?: string,
) {
  return db.$transaction(async (tx) => {
    const a = await tx.automation.findUniqueOrThrow({ where: { id } });
    const topics = a.topics as string[];
    const request = JobRequestSchema.parse({
      ...(a.request as object),
      generation: {
        ...(a.request as any).generation,
        topic: topics[a.runCount % topics.length],
      },
    });
    if (isLive(request) && process.env.ALLOW_LIVE_PROVIDERS !== "true")
      throw new Error("live_providers_disabled");
    const idempotencyKey = `auto-${id}-${occurrence ? occurrence.getTime() : (key ?? randomUUID())}`;
    const existing = await tx.videoJob.findUnique({
      where: { idempotencyKey },
    });
    if (existing) return existing;
    const now = new Date();
    const claimed = await tx.automation.updateMany({
      where: {
        id,
        runCount: a.runCount,
        ...(occurrence ? { enabled: true, nextRunAt: occurrence } : {}),
      },
      data: {
        runCount: { increment: 1 },
        lastRunAt: now,
        lastError: null,
        ...(occurrence
          ? { nextRunAt: new Date(now.getTime() + a.intervalMinutes * 60000) }
          : {}),
      },
    });
    if (!claimed.count) return null;
    const job = await tx.videoJob.create({
      data: {
        idempotencyKey,
        requestHash: createHash("sha256")
          .update(stableJson(request))
          .digest("hex"),
        request,
      },
    });
    await tx.automation.update({ where: { id }, data: { lastJobId: job.id } });
    return job;
  });
}
export async function tickAutomations() {
  const due = await db.automation.findMany({
    where: { enabled: true, nextRunAt: { lte: new Date() } },
    orderBy: { nextRunAt: "asc" },
    take: 20,
  });
  for (const a of due) {
    try {
      await runAutomation(a.id, a.nextRunAt!);
    } catch (e) {
      if (e instanceof Error && e.message === "live_providers_disabled")
        await db.automation.updateMany({
          where: { id: a.id, nextRunAt: a.nextRunAt },
          data: {
            enabled: false,
            nextRunAt: null,
            lastError: "live_providers_disabled",
          },
        });
      else
        console.error(
          JSON.stringify({
            component: "scheduler",
            id: a.id,
            error: "schedule_failed",
          }),
        );
    }
  }
}
