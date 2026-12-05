import { publishOne } from "./integrations/publish-worker";
import { db, queue } from "./runtime";
import { Redis } from "ioredis";
// Single publisher replica. Interrupted transfers require explicit session resume.
await db.publication.updateMany({
  where: { status: "uploading" },
  data: {
    status: "uncertain",
    error: "upload_interrupted_resume_existing_session",
  },
});
let stopped = false;
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    stopped = true;
  });
while (!stopped) {
  try {
    await publishOne();
  } catch {
    console.error(
      JSON.stringify({
        component: "publisher",
        error: "publisher_unavailable",
      }),
    );
  }
  if (!stopped) await new Promise((resolve) => setTimeout(resolve, 3000));
}
const redis = queue.opts.connection;
await queue.close();
if (redis instanceof Redis) await redis.quit();
await db.$disconnect();
