import { Redis } from "ioredis";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, access, rm } from "node:fs/promises";
import { db, queue } from "../src/server/runtime";
import { JobRequestSchema, stableJson } from "../src/server/contracts";
const base = process.env.API_BASE_URL ?? "http://api:3000";
const headers = {
  Authorization: `Bearer ${process.env.API_TOKEN}`,
  "Content-Type": "application/json",
};
const ids: string[] = [],
  checks: string[] = [];
const request = JobRequestSchema.parse({
  generation: { topic: "How Redis Caching Works" },
});
async function call(url: string, method = "GET", body?: unknown, key?: string) {
  return fetch(base + "/v1" + url, {
    method,
    headers: { ...headers, ...(key ? { "Idempotency-Key": key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
try {
  assert.equal(
    (await fetch(base + "/v1/jobs/" + randomUUID(), { method: "DELETE" }))
      .status,
    401,
  );
  assert.equal((await call("/jobs/bad", "DELETE")).status, 400);
  assert.equal((await call("/jobs/" + randomUUID(), "DELETE")).status, 404);
  checks.push("auth, invalid UUID and missing job");
  for (const status of [
    "queued",
    "running",
    "completed",
    "failed",
    "awaiting_audio_approval",
    "deleting",
  ]) {
    const id = randomUUID();
    ids.push(id);
    const dir = "output/jobs/" + id;
    await mkdir(dir, { recursive: true });
    await writeFile(dir + "/preview.wav", "test");
    await db.videoJob.create({
      data: {
        id,
        idempotencyKey: id,
        request,
        requestHash: createHash("sha256")
          .update(stableJson(request))
          .digest("hex"),
        status,
        dispatchPending: false,
        previewPath: "/app/" + dir + "/preview.wav",
      },
    });
    const active = ["queued", "running"].includes(status);
    assert.equal(
      (await call("/jobs/" + id, "DELETE")).status,
      active ? 409 : 204,
    );
    if (active) {
      await access(dir + "/preview.wav");
    } else {
      await assert.rejects(access(dir));
      assert.equal((await call("/jobs/" + id, "DELETE")).status, 204);
      assert.equal((await call("/jobs/" + id)).status, 404);
      assert.equal(
        (await call("/jobs/" + id + "/artifacts/preview")).status,
        404,
      );
      assert.equal((await call("/jobs", "POST", request, id)).status, 410);
      const list = await (await call("/jobs?limit=100")).json();
      assert.ok(!list.items.some((j: { id: string }) => j.id === id));
      assert.equal(
        (await call("/jobs/" + id + "/retry", "POST", {})).status,
        409,
      );
    }
    checks.push(status + ": protected or removed with replay/media guards");
  }
  const blocked = randomUUID();
  ids.push(blocked);
  const blockedDir = "output/jobs/" + blocked;
  await mkdir(blockedDir, { recursive: true });
  await writeFile(blockedDir + "/keep", "cleanup test");
  await db.videoJob.create({
    data: {
      id: blocked,
      idempotencyKey: blocked,
      request,
      requestHash: "cleanup-fixture",
      status: "failed",
      dispatchPending: false,
    },
  });
  const results = await Promise.all([
    call("/jobs/" + blocked, "DELETE"),
    call("/jobs/" + blocked, "DELETE"),
  ]);
  assert.ok(results.every((r) => r.status === 204));
  checks.push("concurrent deletion requests finish safely");
  const counts = await (await call("/overview")).json();
  assert.equal(counts.counts.deleted, undefined);
  checks.push("deleted excluded from overview");
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/deletion.json",
    JSON.stringify({ checks }, null, 2),
  );
  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally {
  await db.videoJob.deleteMany({ where: { id: { in: ids } } });
  for (const id of ids)
    await rm("output/jobs/" + id, { recursive: true, force: true });
  const redis = queue.opts.connection;
  await queue.close();
  if (redis instanceof Redis) await redis.quit();
  await db.$disconnect();
}
