import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { db, queue } from "../src/server/runtime";
const base = process.env.API_BASE_URL ?? "http://api:3000",
  headers = {
    Authorization: `Bearer ${process.env.API_TOKEN}`,
    "Content-Type": "application/json",
  };
async function call(url: string, method = "GET", body?: unknown, key?: string) {
  const r = await fetch(base + "/v1" + url, {
    method,
    headers: { ...headers, ...(key ? { "Idempotency-Key": key } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}
const brands: string[] = [],
  channels: string[] = [],
  automations: string[] = [],
  checks: string[] = [];
try {
  const settings = (await call("/settings")).data;
  assert.equal((await fetch(base + "/v1/brands")).status, 401);
  checks.push("profiles require authentication");
  const a = await call("/brands", "POST", {
    name: "QA Alpha",
    config: {
      ...settings.config,
      brand: { ...settings.config.brand, channelName: "Alpha", logoText: "A" },
    },
  });
  assert.equal(a.status, 201);
  brands.push(a.data.id);
  const b = await call("/brands", "POST", {
    name: "QA Beta",
    config: {
      ...settings.config,
      brand: { ...settings.config.brand, channelName: "Beta", logoText: "B" },
    },
  });
  assert.equal(b.status, 201);
  brands.push(b.data.id);
  checks.push("multiple brands persist separate visual configs");
  const ch = await call("/channels", "POST", {
    name: "QA destination",
    identifier: "@qa-" + randomUUID().slice(0, 8),
  });
  assert.equal(ch.status, 201);
  channels.push(ch.data.id);
  assert.equal(
    (
      await call("/channels", "POST", {
        name: "Duplicate",
        identifier: ch.data.identifier,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("/channels", "POST", {
        name: "Invalid",
        identifier: "https://example.com",
      })
    ).status,
    400,
  );
  checks.push("channel identifiers validated and duplicates rejected");
  const request = {
    generation: { topic: "How Redis Caching Works" },
    storyboardProvider: "mock",
    speechProvider: "mock",
    brandId: a.data.id,
    youtubeChannelId: ch.data.id,
    config: b.data.config,
  };
  const key = randomUUID();
  const j = await call("/jobs", "POST", request, key);
  assert.equal(j.status, 202);
  assert.equal(j.data.request.config.brand.logoText, "A");
  assert.equal(j.data.request.generation.channel, "Alpha");
  assert.equal(j.data.request.selection.channel.identifier, ch.data.identifier);
  assert.equal(j.data.publishApproved, false);
  checks.push(
    "server resolves selected brand and destination without publication",
  );
  const auto = await call("/automations", "POST", {
    name: "QA saved selection",
    topics: ["How Redis Caching Works"],
    intervalMinutes: 1440,
    request,
    enabled: false,
  });
  assert.equal(auto.status, 201);
  automations.push(auto.data.id);
  await call("/brands/" + a.data.id, "PUT", {
    name: "QA changed",
    config: b.data.config,
    archived: true,
  });
  const replay = await call("/jobs", "POST", request, key);
  assert.equal(replay.status, 202);
  assert.equal(replay.data.id, j.data.id);
  assert.equal(replay.data.request.config.brand.logoText, "A");
  checks.push("job replay retains original brand after profile change/archive");
  assert.equal(
    (await call("/jobs", "POST", request, randomUUID())).status,
    400,
  );
  assert.equal(
    (
      await call(
        "/jobs",
        "POST",
        { ...request, brandId: randomUUID() },
        randomUUID(),
      )
    ).status,
    400,
  );
  checks.push("new jobs reject archived and missing brands");
  const updated = await call("/automations/" + auto.data.id, "PUT", {
    name: auto.data.name,
    topics: auto.data.topics,
    intervalMinutes: 1440,
    enabled: false,
    request: auto.data.request,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.request.config.brand.logoText, "A");
  const run = await call(
    "/automations/" + auto.data.id + "/run",
    "POST",
    {},
    randomUUID(),
  );
  assert.equal(run.status, 202);
  assert.equal(run.data.request.config.brand.logoText, "A");
  assert.equal(run.data.request.selection.channel.id, ch.data.id);
  checks.push("automation edits and runs preserve original selected snapshots");
  const switched = await call("/automations/" + auto.data.id, "PUT", {
    name: auto.data.name,
    topics: auto.data.topics,
    intervalMinutes: 1440,
    enabled: false,
    request: { ...auto.data.request, brandId: b.data.id },
  });
  assert.equal(switched.status, 200);
  assert.equal(switched.data.request.config.brand.logoText, "B");
  checks.push("automation brand switch resolves the new profile");
  await call("/channels/" + ch.data.id, "PUT", {
    name: ch.data.name,
    identifier: ch.data.identifier,
    archived: true,
  });
  assert.equal(
    (
      await call(
        "/jobs",
        "POST",
        { ...request, brandId: b.data.id },
        randomUUID(),
      )
    ).status,
    400,
  );
  checks.push("archived destinations rejected for new jobs");
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/brands.json",
    JSON.stringify({ passed: true, checks }, null, 2),
  );
  console.log(JSON.stringify({ passed: checks.length }));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.automation.deleteMany({ where: { id: { in: automations } } });
  await db.brandProfile.deleteMany({ where: { id: { in: brands } } });
  await db.youtubeChannel.deleteMany({ where: { id: { in: channels } } });
  await queue.close();
  await db.$disconnect();
  process.exit(process.exitCode ?? 0);
}
