import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { Redis } from "ioredis";
import { db, queue } from "../src/server/runtime";
import { JobId, JobRequestSchema, stableJson } from "../src/server/contracts";
import { RenderDataSchema, StoryboardSchema } from "../src/domain/storyboard";
import { ElevenLabsProvider } from "../src/providers/elevenlabs";

// Explicit operator recovery, not an automatic provider retry.
try {
  const id = JobId.parse(process.argv[2]);
  const row = await db.videoJob.findUniqueOrThrow({ where: { id } });
  assert(
    row.status === "failed" &&
      row.stage === "rendering" &&
      row.errorCode === "render_failed" &&
      row.attempt < 3,
    "Job is not eligible for cached render retry",
  );
  const request = JobRequestSchema.parse(row.request);
  assert(
    request.speechProvider === "elevenlabs" &&
      row.generationDir &&
      row.approvedPreviewSha256,
  );
  const dir = path.resolve("output/jobs", id);
  const data = RenderDataSchema.parse(
    JSON.parse(await readFile(path.join(dir, "video.prepared.json"), "utf8")),
  );
  const storyboardText = await readFile(
    path.join(row.generationDir, "storyboard.json"),
    "utf8",
  );
  const storyboard = StoryboardSchema.parse(JSON.parse(storyboardText));
  assert.equal(
    stableJson(data.storyboard),
    stableJson(storyboard),
    "Prepared storyboard changed",
  );
  const identity = new ElevenLabsProvider(
    async () => {
      throw Error("Provider calls prohibited in preflight");
    },
    request.speechOptions,
    "offline-preflight",
  ).identity;
  const sha = (value: string | Buffer) =>
    createHash("sha256").update(value).digest("hex");
  assert.equal(
    await readFile(path.join(dir, "speech-fingerprint.txt"), "utf8"),
    sha(identity + storyboardText),
    "Approved speech identity changed",
  );
  assert.equal(
    sha(await readFile(path.resolve("public", data.tracks[0].audio))),
    row.approvedPreviewSha256,
  );
  for (const [i, scene] of data.storyboard.scenes.entries()) {
    const key = sha(
      identity +
        JSON.stringify({
          text: scene.narration,
          previousText: storyboard.scenes[i - 1]?.narration ?? "",
          nextText: storyboard.scenes[i + 1]?.narration ?? "",
        }),
    );
    assert.equal(data.tracks[i].cacheKey, key, "Speech cache identity changed");
    await access(path.resolve("public", data.tracks[i].audio));
  }
  console.log(
    JSON.stringify({ jobId: id, verifiedCachedTracks: data.tracks.length }),
  );
  if (process.argv.includes("--retry")) {
    const response = await fetch(
      (process.env.API_BASE_URL ?? "http://api:3000") + `/v1/jobs/${id}/retry`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: "{}",
      },
    );
    assert.equal(response.status, 202, `Retry rejected: ${response.status}`);
    console.log(JSON.stringify({ jobId: id, retryAccepted: true }));
  }
} finally {
  const redis = queue.opts.connection;
  await queue.close();
  if (redis instanceof Redis) await redis.quit();
  await db.$disconnect();
}
