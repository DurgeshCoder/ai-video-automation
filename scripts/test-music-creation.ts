import { Redis } from "ioredis";
import { execFileSync } from "node:child_process";
import { rename } from "node:fs/promises";
import { storage, bucket } from "../src/server/integrations/storage";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { db, queue } from "../src/server/runtime";
import { VideoConfigSchema } from "../src/domain/config";
const base = process.env.API_BASE_URL ?? "http://api:3000";
const auth = {
  Authorization: `Bearer ${process.env.API_TOKEN}`,
  "Content-Type": "application/json",
};
const checks: string[] = [],
  observed = new Set<string>();
let brandId: string | undefined,
  channelId: string | undefined,
  jobId: string | undefined;
async function call(url: string, method = "GET", body?: unknown, key?: string) {
  const response = await fetch(base + "/v1" + url, {
    method,
    headers: { ...auth, ...(key ? { "Idempotency-Key": key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.ok(response.ok, `Request failed: ${response.status}`);
  return data;
}
async function wait(status: string) {
  const deadline = Date.now() + 600000;
  while (Date.now() < deadline) {
    const job = await call(`/jobs/${jobId}`);
    const phase = `${job.status}:${job.stage}`;
    if (!observed.has(phase)) {
      observed.add(phase);
      console.log(JSON.stringify({ jobId, phase }));
    }
    if (job.status === status) return job;
    assert.notEqual(job.status, "failed", `Mock job failed: ${job.error}`);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("Creation test timed out");
}
try {
  await mkdir("output/extensions-fixtures", { recursive: true });
  execFileSync("ffmpeg", [
    "-nostdin",
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220:duration=8",
    "output/extensions-fixtures/background.wav",
  ]);
  const upload = await fetch(
    base +
      "/v1/media/music?name=QA%20generated%20tone&licensed=true&attribution=Generated%20test%20tone",
    {
      method: "POST",
      headers: { ...auth, "Content-Type": "audio/wav" },
      body: await readFile("output/extensions-fixtures/background.wav"),
    },
  );
  assert.equal(upload.status, 201);
  const music = await upload.json();

  const config = VideoConfigSchema.parse({
    brand: { channelName: "Creation QA", logoText: "QA" },
    theme: { accent: "#7ca7ff" },
  });
  const brand = await call("/brands", "POST", {
    name: "Creation smoke test",
    config,
  });
  brandId = brand.id;
  const channel = await call("/channels", "POST", {
    name: "Creation smoke destination",
    identifier: `@qa_${randomUUID().slice(0, 8)}`,
  });
  channelId = channel.id;
  const job = await call(
    "/jobs",
    "POST",
    {
      generation: { topic: "How HTTP Works", targetSeconds: 20, maxScenes: 3 },
      storyboardProvider: "mock",
      speechProvider: "mock",
      music: { assetId: music.id, volume: 0.12, ducking: true },
      brandId,
      youtubeChannelId: channelId,
    },
    `creation-${randomUUID()}`,
  );
  jobId = job.id;
  assert.equal(job.request.selection.brand.id, brandId);
  assert.equal(job.request.selection.channel.id, channelId);
  assert.equal(job.request.config.brand.channelName, "Creation QA");
  checks.push("Selected brand and destination snapshotted by server");
  const preview = await wait("awaiting_audio_approval");
  assert.equal(preview.artifacts.video, null);
  assert.equal(preview.publishApproved, false);
  assert.equal(
    (await fetch(base + preview.artifacts.preview, { headers: auth })).status,
    200,
  );
  checks.push("Preview available; full video waits for audio approval");
  await call(`/jobs/${jobId}/approve-audio`, "POST", {
    previewSha256: preview.previewSha256,
  });
  const final = await wait("completed");
  assert.equal(final.publishApproved, false);
  assert.ok(final.videoSha256);
  assert.equal((await fetch(base + final.artifacts.video)).status, 401);
  const download = await fetch(base + final.artifacts.video, { headers: auth });
  assert.equal(download.status, 200);
  assert.ok((await download.arrayBuffer()).byteLength > 1000);
  checks.push(
    "Verified MP4 downloadable with authentication; publishing remains false",
  );
  const props = JSON.parse(
    await readFile(`output/jobs/${jobId}/video.props.json`, "utf8"),
  );
  assert.equal(props.config.brand.channelName, "Creation QA");
  assert.equal(props.config.brand.logoText, "QA");
  assert.equal(props.config.theme.accent, "#7ca7ff");
  checks.push("Rendered props contain the selected brand configuration");
  assert.equal(final.request.music.assetId, music.id);
  const object = await storage().statObject(
    bucket(),
    "jobs/" + jobId + "/video.mp4",
  );
  assert.ok(object.size > 1000);
  const file = "output/jobs/" + jobId + "/video.mp4";
  await rename(file, file + ".local-check");
  try {
    const remote = await fetch(base + final.artifacts.video, { headers: auth });
    assert.equal(remote.status, 200);
    assert.equal((await remote.arrayBuffer()).byteLength, object.size);
  } finally {
    await rename(file + ".local-check", file);
  }
  await db.mediaAsset.update({
    where: { id: music.id },
    data: { archived: true },
  });
  checks.push(
    "Ducked music request retained; MP4 downloads from MinIO with local MP4 temporarily absent",
  );
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/music-creation.json",
    JSON.stringify(
      {
        jobId,
        checks,
        observed: [...observed],
        providers: "mock",
        publishApproved: false,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: checks.length, jobId }));
} finally {
  // Remove only profiles created by this test. Job retains immutable snapshots for inspection.
  if (brandId) await db.brandProfile.delete({ where: { id: brandId } });
  if (channelId) await db.youtubeChannel.delete({ where: { id: channelId } });
  const redis = queue.opts.connection;
  await queue.close();
  if (redis instanceof Redis) await redis.quit();
  await db.$disconnect();
}
