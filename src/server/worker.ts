import { tickAutomations } from "./admin/scheduler";
import { Redis } from "ioredis";
import { Worker } from "bullmq";
import { db, queue, connection, dispatch } from "./runtime";
import { execute } from "./pipeline";
const worker = new Worker(
  "video-jobs",
  async (job) => execute(job.data.id, job.data.revision),
  {
    connection: new Redis({ ...connection, maxRetriesPerRequest: null }),
    concurrency: 1,
    lockDuration: 60000,
    maxStalledCount: 1,
  },
);
worker.on("error", () =>
  console.error(
    JSON.stringify({ component: "worker", error: "worker_unavailable" }),
  ),
);
let dispatching = false;
async function tick() {
  if (dispatching) return;
  dispatching = true;
  try {
    await tickAutomations();
    await dispatch();
  } catch {
    console.error(
      JSON.stringify({
        component: "dispatcher",
        error: "dispatch_unavailable",
      }),
    );
  } finally {
    dispatching = false;
  }
}
const timer = setInterval(() => void tick(), 3000);
void tick();
console.log(JSON.stringify({ component: "worker", state: "started" }));
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, async () => {
    clearInterval(timer);
    await worker.close();
    await queue.close();
    await db.$disconnect();
    process.exit(0);
  });
