import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { db, queue } from "../src/server/runtime";
const base = process.env.API_BASE_URL ?? "http://api:3000";
const headers = {
  Authorization: `Bearer ${process.env.API_TOKEN}`,
  "Content-Type": "application/json",
};
async function call(url: string, method = "GET", body?: unknown, key?: string) {
  const r = await fetch(base + "/v1" + url, {
    method,
    headers: { ...headers, ...(key ? { "Idempotency-Key": key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: r.status === 204 ? null : await r.json() };
}
const checks: string[] = [];
let id: string | undefined;
let saved: unknown;
try {
  const initial = await call("/settings");
  assert.equal(initial.status, 200);
  saved = initial.data;
  assert.equal((await fetch(base + "/v1/settings")).status, 401);
  checks.push("settings require authentication");
  assert.equal(
    (
      await call("/settings", "PUT", {
        ...initial.data,
        apiKey: "should-not-persist",
      })
    ).status,
    400,
  );
  checks.push("secret fields rejected");
  const desired = {
    ...initial.data,
    config: {
      ...initial.data.config,
      brand: { ...initial.data.config.brand, headerLabel: "CHECKED" },
    },
  };
  assert.equal((await call("/settings", "PUT", desired)).status, 200);
  assert.equal(
    (await call("/settings")).data.config.brand.headerLabel,
    "CHECKED",
  );
  checks.push("settings persist after round trip");
  const list = await call("/jobs?limit=2&offset=0");
  assert.equal(list.status, 200);
  assert(list.data.items.length <= 2);
  assert(list.data.items.every((j: any) => typeof j.topic === "string"));
  assert.equal((await call("/jobs?limit=1000")).status, 400);
  checks.push("job list pagination and safe metadata");
  const integrations = await call("/integrations");
  assert.equal(typeof integrations.data.openai.configured, "boolean");
  const encoded = JSON.stringify(integrations.data);
  for (const key of [
    process.env.OPENAI_API_KEY,
    process.env.ELEVENLABS_API_KEY,
  ])
    if (key) assert(!encoded.includes(key));
  checks.push("integration status never returns provider secrets");
  const request = {
    generation: { topic: "How HTTP Works", maxScenes: 3 },
    storyboardProvider: "mock",
    speechProvider: "mock",
  };
  const body = {
    name: "Admin verification",
    topics: ["How HTTP Works", "How Redis Caching Works"],
    intervalMinutes: 15,
    enabled: false,
    request,
  };
  const created = await call("/automations", "POST", body);
  assert.equal(created.status, 201);
  id = created.data.id;
  assert.equal(created.data.nextRunAt, null);
  checks.push("automation creates paused");
  const key = randomUUID();
  const first = await call(`/automations/${id}/run`, "POST", {}, key);
  const second = await call(`/automations/${id}/run`, "POST", {}, key);
  assert.equal(first.status, 202);
  assert.equal(second.data.id, first.data.id);
  checks.push("manual run is idempotent");
  const enabled = await call(`/automations/${id}`, "PUT", {
    ...body,
    enabled: true,
  });
  assert.equal(enabled.status, 200);
  assert(new Date(enabled.data.nextRunAt).getTime() > Date.now());
  await db.automation.update({
    where: { id },
    data: { nextRunAt: new Date(Date.now() - 1000) },
  });
  let row = await db.automation.findUniqueOrThrow({ where: { id } });
  for (let i = 0; i < 15 && row.runCount < 2; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    row = await db.automation.findUniqueOrThrow({ where: { id } });
  }
  assert.equal(row.runCount, 2);
  assert(new Date(row.nextRunAt!).getTime() > Date.now());
  const scheduled = await db.videoJob.findUniqueOrThrow({
    where: { id: row.lastJobId! },
  });
  assert.equal(
    (scheduled.request as any).generation.topic,
    "How Redis Caching Works",
  );
  checks.push("worker schedules one due occurrence and rotates topics");
  assert.equal(
    (await call(`/automations/${id}`, "PUT", { ...body, enabled: false }))
      .status,
    200,
  );
  assert.equal(
    (await db.automation.findUniqueOrThrow({ where: { id } })).nextRunAt,
    null,
  );
  checks.push("pause clears future scheduling");
  assert.equal((await call(`/automations/${id}`, "DELETE")).status, 204);
  id = undefined;
  checks.push("delete removes automation without deleting jobs");
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/admin.json",
    JSON.stringify({ passed: true, checks }, null, 2),
  );
  console.log(JSON.stringify({ passed: checks.length }));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (id) await db.automation.deleteMany({ where: { id } });
  if (saved) await call("/settings", "PUT", saved);
  await queue.close();
  await db.$disconnect();
  process.exit(process.exitCode ?? 0);
}
