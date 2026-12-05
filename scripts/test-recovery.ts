import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const base = process.env.API_BASE_URL ?? "http://api:3000";
async function call(url: string, method = "GET", body?: unknown) {
  const r = await fetch(base + url, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.API_TOKEN}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `recover-${randomUUID()}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
async function wait(id: string, state: string) {
  for (let i = 0; i < 90; i++) {
    const r = await call(`/v1/jobs/${id}`);
    if (r.data.status === state) return r.data;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("poll timeout");
}
await mkdir("output/checks", { recursive: true });
if (process.argv[2] === "enqueue-offline") {
  const r = await call("/v1/jobs", "POST", {
    generation: { topic: "How HTTP Works", maxScenes: 3 },
  });
  assert.equal(r.status, 202);
  assert.equal(r.data.status, "queued");
  await writeFile(
    "output/checks/recovery-job.json",
    JSON.stringify({ id: r.data.id }),
  );
  console.log("Accepted durable queued job while Redis is unavailable");
} else if (process.argv[2] === "check-recovery") {
  const { id } = JSON.parse(
    await readFile("output/checks/recovery-job.json", "utf8"),
  );
  await wait(id, "awaiting_audio_approval");
  await writeFile(
    "output/checks/recovery.json",
    JSON.stringify(
      {
        passed: true,
        id,
        checks: [
          "accepted while Redis stopped",
          "dispatched after Redis restart",
          "completed preview without manual resubmission",
        ],
      },
      null,
      2,
    ),
  );
  console.log("Redis restart recovery passed");
} else {
  const r = await call("/v1/jobs", "POST", {
    generation: { topic: "Unsupported mock fixture topic" },
  });
  assert.equal(r.status, 202);
  const id = r.data.id;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const failed = await wait(id, "failed");
    assert.equal(failed.attempt, attempt);
    assert.equal(failed.error, "pipeline_failed");
    const retry = await call(`/v1/jobs/${id}/retry`, "POST", {});
    assert.equal(retry.status, attempt < 3 ? 202 : 409);
  }
  await writeFile(
    "output/checks/retry.json",
    JSON.stringify(
      {
        passed: true,
        id,
        checks: [
          "failed provider persisted",
          "explicit retry advances attempt",
          "retry capped at three",
          "safe errors only",
        ],
      },
      null,
      2,
    ),
  );
  console.log("Failure and bounded retry checks passed");
}
