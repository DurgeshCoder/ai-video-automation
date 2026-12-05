import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.API_BASE_URL ?? "http://api:3000";
const headers = {
  Authorization: `Bearer ${process.env.API_TOKEN}`,
  "Content-Type": "application/json",
};
const key = `test-${randomUUID()}`;
const body = {
  generation: { topic: "How HTTP Works", maxScenes: 3, targetSeconds: 20 },
  storyboardProvider: "mock",
  speechProvider: "mock",
};
const checks: string[] = [];
async function request(
  url: string,
  method = "GET",
  data?: unknown,
  extra: Record<string, string> = {},
) {
  const r = await fetch(base + url, {
    method,
    headers: { ...headers, ...extra },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  return { status: r.status, data: await r.json() };
}
async function wait(id: string, status: string) {
  const end = Date.now() + 600000;
  while (Date.now() < end) {
    const r = await request(`/v1/jobs/${id}`);
    assert.equal(r.status, 200);
    if (r.data.status === status) return r.data;
    if (r.data.status === "failed")
      throw new Error(`job failed: ${r.data.error}`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("Job poll timed out");
}
try {
  assert.equal(
    (await fetch(base + "/v1/jobs/00000000-0000-4000-8000-000000000000"))
      .status,
    401,
  );
  checks.push("missing auth rejected");
  assert.equal(
    (
      await request(
        "/v1/jobs",
        "POST",
        { generation: { topic: "x" } },
        { "Idempotency-Key": key },
      )
    ).status,
    400,
  );
  checks.push("invalid input rejected");
  assert.equal(
    (
      await request(
        "/v1/jobs",
        "POST",
        { ...body, speechProvider: "elevenlabs" },
        { "Idempotency-Key": key },
      )
    ).status,
    400,
  );
  checks.push("live providers disabled by default");
  const created = await request("/v1/jobs", "POST", body, {
    "Idempotency-Key": key,
  });
  assert.equal(created.status, 202);
  const id = created.data.id;
  checks.push("mock job accepted");
  const repeated = await request("/v1/jobs", "POST", body, {
    "Idempotency-Key": key,
  });
  assert.equal(repeated.data.id, id);
  checks.push("idempotent replay");
  assert.equal(
    (
      await request(
        "/v1/jobs",
        "POST",
        { ...body, generation: { ...body.generation, targetSeconds: 25 } },
        { "Idempotency-Key": key },
      )
    ).status,
    409,
  );
  checks.push("idempotency conflict");
  assert.equal((await request(`/v1/jobs/${id}/retry`, "POST", {})).status, 409);
  checks.push("retry rejects active job");
  const preview = await wait(id, "awaiting_audio_approval");
  assert.equal(preview.publishApproved, false);
  assert.equal(
    (await fetch(base + preview.artifacts.preview, { headers })).status,
    200,
  );
  checks.push("worker persists downloadable preview and waits");
  assert.equal(
    (
      await request(`/v1/jobs/${id}/approve-audio`, "POST", {
        previewSha256: "0".repeat(64),
      })
    ).status,
    409,
  );
  checks.push("wrong preview hash rejected");
  assert.equal(
    (
      await request(`/v1/jobs/${id}/approve-audio`, "POST", {
        previewSha256: preview.previewSha256,
      })
    ).status,
    202,
  );
  checks.push("current preview approval accepted");
  const done = await wait(id, "completed");
  assert.equal(done.publishApproved, false);
  assert.match(done.videoSha256, /^[a-f0-9]{64}$/);
  checks.push("job completed with private artifact hash");
  const video = await fetch(base + done.artifacts.video, { headers });
  assert.equal(video.status, 200);
  assert.equal(video.headers.get("content-type"), "video/mp4");
  assert((await video.arrayBuffer()).byteLength > 1000);
  checks.push("authenticated MP4 download");
  assert.equal((await fetch(base + done.artifacts.video)).status, 401);
  checks.push("video not publicly accessible");
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/api.json",
    JSON.stringify({ passed: true, jobId: id, checks }, null, 2),
  );
  console.log(JSON.stringify({ passed: checks.length, jobId: id }));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
}
