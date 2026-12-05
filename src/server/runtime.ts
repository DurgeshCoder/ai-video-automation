import { Redis } from "ioredis";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Queue } from "bullmq";
export const db = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 5000,
  }),
});
const url = new URL(process.env.REDIS_URL ?? "redis://redis:6379");
export const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: url.username || undefined,
  password: url.password ? decodeURIComponent(url.password) : undefined,
  db: Number(url.pathname.slice(1) || 0),
  ...(url.protocol === "rediss:" ? { tls: {} } : {}),
};
export const queue = new Queue("video-jobs", {
  connection: new Redis({
    ...connection,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  }),
});
queue.on("error", () =>
  console.error(
    JSON.stringify({ component: "queue", error: "redis_unavailable" }),
  ),
);
export async function dispatch() {
  const rows = await db.videoJob.findMany({
    where: { dispatchPending: true, status: "queued" },
    take: 100,
    orderBy: { createdAt: "asc" },
  });
  for (const row of rows) {
    await queue.add(
      "video",
      { id: row.id, revision: row.revision },
      {
        jobId: `${row.id}-${row.revision}`,
        attempts: 1,
        removeOnComplete: false,
        removeOnFail: false,
      },
    );
    await db.videoJob.updateMany({
      where: { id: row.id, revision: row.revision, status: "queued" },
      data: { dispatchPending: false },
    });
  }
}
