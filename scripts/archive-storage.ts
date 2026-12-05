import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { Redis } from "ioredis";
import { db, queue } from "../src/server/runtime";
import {
  archiveJob,
  deleteObjects,
  putFile,
  ensureBucket,
} from "../src/server/integrations/storage";
let jobs = 0,
  assets = 0;
try {
  await ensureBucket();
  for (const job of await db.videoJob.findMany({
    where: {
      status: { in: ["completed", "awaiting_audio_approval", "failed"] },
    },
    select: { id: true },
  })) {
    const directory = path.resolve("output/jobs", job.id);
    try {
      await stat(directory);
    } catch {
      continue;
    }
    await archiveJob(job.id, directory);
    const current = await db.videoJob.findUnique({
      where: { id: job.id },
      select: { status: true },
    });
    if (!current || ["deleted", "deleting"].includes(current.status)) {
      await deleteObjects("jobs/" + job.id + "/");
      continue;
    }
    jobs++;
  }
  for (const dir of ["public/uploads", "public/audio"]) {
    for (const file of await readdir(dir, { withFileTypes: true }).catch(
      () => [],
    )) {
      if (!file.isFile() || !file.name.match(/^[a-zA-Z0-9_.-]+$/)) continue;
      const mime = file.name.endsWith(".png")
        ? "image/png"
        : file.name.endsWith(".wav")
          ? "audio/wav"
          : file.name.endsWith(".mp3")
            ? "audio/mpeg"
            : "application/octet-stream";
      const key = dir.endsWith("uploads")
        ? "assets/logos/" + file.name
        : "assets/audio/" + file.name;
      await putFile(key, path.join(dir, file.name), mime);
      assets++;
    }
  }
  console.log(
    JSON.stringify({
      archivedJobs: jobs,
      sharedAssets: assets,
      localFilesPreserved: true,
    }),
  );
} finally {
  const redis = queue.opts.connection;
  await queue.close();
  if (redis instanceof Redis) await redis.quit();
  await db.$disconnect();
}
