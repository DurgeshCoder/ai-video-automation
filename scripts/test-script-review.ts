import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.API_BASE_URL ?? "http://api:3000";
const headers = {
  Authorization: `Bearer ${process.env.API_TOKEN}`,
  "Content-Type": "application/json",
};

async function request(url: string, method = "GET", data?: unknown, extra: Record<string, string> = {}) {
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
    if (r.data.status === "failed") throw new Error(`job failed: ${r.data.error}`);
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error(`Timed out waiting for ${status}`);
}

const checks: string[] = [];
const key = `script-${randomUUID()}`;

const created = await request(
  "/v1/jobs",
  "POST",
  {
    generation: { topic: "How HTTP Works", maxScenes: 3, targetSeconds: 20 },
    storyboardProvider: "mock",
    speechProvider: "mock",
    reviewScript: true,
  },
  { "Idempotency-Key": key },
);
assert.equal(created.status, 202);
const id = created.data.id;
checks.push("job with reviewScript accepted");

const awaitingScript = await wait(id, "awaiting_script_approval");
assert.equal(awaitingScript.stage, "script_review");
assert.equal(awaitingScript.artifacts.preview, null);
checks.push("paused at awaiting_script_approval before TTS");

const sb = await request(`/v1/jobs/${id}/storyboard`);
assert.equal(sb.status, 200);
assert.equal(sb.data.editable, true);
assert.ok(sb.data.storyboard.scenes.length > 0);
checks.push("fetched editable storyboard");

const edited = structuredClone(sb.data.storyboard);
edited.scenes[0].title = "HTTP Flow Edited";
edited.scenes[0].narration = "HTTP requests move between client and server.";

const saved = await request(`/v1/jobs/${id}/storyboard`, "PUT", { storyboard: edited });
assert.equal(saved.status, 200);
assert.equal(saved.data.storyboard.scenes[0].title, "HTTP Flow Edited");
checks.push("saved edited storyboard");

const approvedScript = await request(`/v1/jobs/${id}/approve-script`, "POST", {});
assert.equal(approvedScript.status, 202);
checks.push("approved script and queued voice preview");

const awaitingAudio = await wait(id, "awaiting_audio_approval");
assert.ok(awaitingAudio.previewSha256);
checks.push("generated scene 1 preview after script approval");

const approvedAudio = await request(`/v1/jobs/${id}/approve-audio`, "POST", {
  previewSha256: awaitingAudio.previewSha256,
});
assert.equal(approvedAudio.status, 202);

const completed = await wait(id, "completed");
assert.match(completed.videoSha256, /^[a-f0-9]{64}$/);
checks.push("completed full render and verification from edited storyboard");

await mkdir("output/checks", { recursive: true });
await writeFile(
  "output/checks/script-review.json",
  JSON.stringify({ passed: true, jobId: id, checks }, null, 2),
);
console.log(JSON.stringify({ passed: checks.length, jobId: id }));
