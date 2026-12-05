import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { Redis } from "ioredis";
import { db, queue } from "../src/server/runtime";
import { createApp } from "../src/server/app";
import { googleClient } from "../src/server/integrations/youtube-client";
import { publishOne } from "../src/server/integrations/publish-worker";
import { seal } from "../src/server/integrations/secrets";
import { accountKey } from "../src/server/integrations/accounts";
import {
  storage,
  bucket,
  deleteObjects,
  putFile,
} from "../src/server/integrations/storage";
import { JobRequestSchema, stableJson } from "../src/server/contracts";
process.env.YOUTUBE_CLIENT_ID = "simulation-client";
process.env.YOUTUBE_CLIENT_SECRET = "simulation-secret";
process.env.ALLOW_YOUTUBE_PUBLISHING = "true";
const token = "test-operator-token-extensions-only";
const server = createApp(token).listen(4010, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const root = "http://127.0.0.1:4010",
  headers = {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  };
const ids: string[] = [],
  accounts: string[] = [],
  assets: string[] = [],
  checks: string[] = [];
let channelId = "",
  connectionId = "";
async function call(url: string, method = "GET", body?: unknown) {
  const response = await fetch(root + "/v1" + url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    data: response.status === 204 ? null : await response.json(),
  };
}
const sim = process.env.GOOGLE_SIMULATION_URL || "http://127.0.0.1:4500/google";
const transport: typeof fetch = (input, init) => {
  const url = new URL(String(input));
  return fetch(sim + url.pathname + url.search, init);
};
const google = googleClient(transport);
try {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(sim + "/__stats");
      if (response.ok) break;
    } catch {}
    if (attempt === 29) throw new Error("simulation_not_ready");
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.equal((await fetch(root + "/v1/provider-accounts")).status, 401);
  const a = await call("/provider-accounts", "POST", {
    provider: "openai",
    name: "Disposable OpenAI",
    apiKey: "test-secret-openai-extensions",
  });
  assert.equal(a.status, 201);
  accounts.push(a.data.id);
  assert.equal(a.data.secret, undefined);
  assert.equal(
    await accountKey("openai", a.data.id),
    "test-secret-openai-extensions",
  );
  const row = await db.providerAccount.findUniqueOrThrow({
    where: { id: a.data.id },
  });
  assert.ok(!row.secret.includes("test-secret"));
  await assert.rejects(accountKey("elevenlabs", a.data.id));
  checks.push("provider credentials encrypted, redacted and provider-bound");
  assert.equal(
    (await call("/provider-accounts/" + a.data.id, "PATCH", { archived: true }))
      .status,
    200,
  );
  const invalid = await fetch(root + "/v1/jobs", {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": randomUUID() },
    body: JSON.stringify({
      generation: { topic: "How Redis Works" },
      openaiAccountId: a.data.id,
    }),
  });
  assert.equal(invalid.status, 400);
  checks.push("archived accounts rejected for new jobs");
  assert.equal((await call("/storage")).data.ready, true);
  const temp = "output/extensions-fixtures";
  await mkdir(temp, { recursive: true });
  execFileSync("ffmpeg", [
    "-nostdin",
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=220:duration=4",
    temp + "/tone.wav",
  ]);
  const bytes = await readFile(temp + "/tone.wav");
  const upload = await fetch(
    root +
      "/v1/media/music?name=Disposable%20tone&licensed=true&attribution=Generated%20test%20tone",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "audio/wav",
      },
      body: bytes,
    },
  );
  assert.equal(upload.status, 201);
  const music = await upload.json();
  assets.push(music.id);
  assert.equal(music.kind, "music");
  assert.ok(music.duration >= 3.9);
  const playback = await fetch(root + "/v1/media/" + music.id + "/content", {
    headers: { Authorization: "Bearer " + token, Range: "bytes=0-31" },
  });
  assert.equal(playback.status, 206);
  assert.equal((await playback.arrayBuffer()).byteLength, 32);
  const bad = await fetch(root + "/v1/media/music?name=bad&licensed=true", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "audio/wav" },
    body: "not music",
  });
  assert.equal(bad.status, 400);
  checks.push(
    "MinIO audio normalization, private range playback and invalid upload rejection",
  );
  const start = await call("/youtube/connect", "POST", {});
  assert.equal(start.status, 200);
  assert.ok(start.data.url.startsWith("https://accounts.google.com/"));
  assert.equal(
    (
      await fetch(
        root +
          "/oauth/youtube/callback?state=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&code=fake",
      )
    ).status,
    400,
  );
  const query = new URL(start.data.url).searchParams,
    state = query.get("state")!;
  assert.equal(
    (
      await fetch(
        root + "/oauth/youtube/callback?state=" + state + "&code=fake",
      )
    ).status,
    400,
  );
  await db.oAuthAttempt.deleteMany({
    where: { stateHash: createHash("sha256").update(state).digest("hex") },
  });
  checks.push(
    "OAuth initiation and invalid/mismatched browser state rejection",
  );
  const exchange = await google.exchange("sim-code", "sim-verifier");
  assert.equal(exchange.access_token, "sim-access");
  const channels = await google.channels(exchange.access_token);
  assert.equal(channels[0].id, "UCaaaaaaaaaaaaaaaaaaaaaa");
  await assert.rejects(google.refresh("revoked"));
  const channel = await db.youtubeChannel.create({
    data: { name: "Disposable simulation channel", identifier: channels[0].id },
  });
  channelId = channel.id;
  const connection = await db.youtubeConnection.create({
    data: {
      channelId: channels[0].id,
      channelProfileId: channel.id,
      name: channel.name,
      refreshToken: seal("sim-refresh", "youtube:" + channels[0].id),
    },
  });
  connectionId = connection.id;
  checks.push(
    "Google adapter token exchange, refresh rejection and channel identity over HTTP simulation",
  );
  for (const fail of [false, true]) {
    const id = randomUUID();
    ids.push(id);
    const dir = "output/jobs/" + id;
    await mkdir(dir, { recursive: true });
    const file = dir + "/video.mp4";
    await writeFile(file, Buffer.alloc(1024 * 1024, 3));
    const hash = createHash("sha256")
      .update(await readFile(file))
      .digest("hex");
    const request = JobRequestSchema.parse({
      generation: { topic: "How Redis Works" },
      music: { assetId: music.id, volume: 0.1, ducking: true },
      youtubeChannelId: channel.id,
    });
    await db.videoJob.create({
      data: {
        id,
        idempotencyKey: id,
        requestHash: createHash("sha256")
          .update(stableJson(request))
          .digest("hex"),
        request,
        status: "completed",
        dispatchPending: false,
        videoPath: "/app/" + file,
        videoSha256: hash,
      },
    });
    const metadata = {
      title: fail ? "Fail transfer once" : "Approved simulation",
      description: "Generated test tone",
      tags: ["redis"],
      privacy: "private",
      publishAt: null,
      madeForKids: false,
      containsSyntheticMedia: true,
    };
    const saved = await call("/jobs/" + id + "/publication", "PUT", {
      channelProfileId: channel.id,
      metadata,
      expectedHash: null,
    });
    assert.equal(saved.status, 200);
    assert.equal(
      (
        await call("/jobs/" + id + "/publication/approve", "POST", {
          confirm: true,
          approvalHash: "a".repeat(64),
        })
      ).status,
      409,
    );
    process.env.ALLOW_YOUTUBE_PUBLISHING = "false";
    assert.equal(
      (
        await call("/jobs/" + id + "/publication/approve", "POST", {
          confirm: true,
          approvalHash: saved.data.approvalHash,
        })
      ).status,
      409,
    );
    process.env.ALLOW_YOUTUBE_PUBLISHING = "true";
    assert.equal(
      (
        await call("/jobs/" + id + "/publication/approve", "POST", {
          confirm: true,
          approvalHash: saved.data.approvalHash,
        })
      ).status,
      202,
    );
    assert.equal((await call("/jobs/" + id, "DELETE")).status, 409);
    assert.equal(
      (
        await call("/jobs/" + id + "/publication", "PUT", {
          channelProfileId: channel.id,
          metadata,
          expectedHash: saved.data.approvalHash,
        })
      ).status,
      409,
    );
    const before = await (await fetch(sim + "/__stats")).json();
    await publishOne(google, saved.data.id);
    let published = await db.publication.findUniqueOrThrow({
      where: { id: saved.data.id },
    });
    if (fail) {
      assert.equal(published.status, "uncertain");
      assert.ok(published.session);
      assert.ok(!published.session.includes("googleapis"));
      assert.equal(
        (
          await call("/jobs/" + id + "/publication/resume", "POST", {
            confirm: true,
          })
        ).status,
        202,
      );
      await publishOne(google, published.id);
      published = await db.publication.findUniqueOrThrow({
        where: { id: published.id },
      });
    }
    assert.equal(published.status, "uploaded");
    assert.equal(published.youtubeId, "simVideo001");
    assert.equal(published.actualPrivacy, "private");
    await publishOne(google, published.id);
    const after = await (await fetch(sim + "/__stats")).json();
    assert.equal(after.starts - before.starts, 1);
    await putFile("jobs/" + id + "/video.mp4", file, "video/mp4");
    assert.equal((await call("/jobs/" + id, "DELETE")).status, 204);
    await assert.rejects(
      storage().statObject(bucket(), "jobs/" + id + "/video.mp4"),
    );
    checks.push(
      fail
        ? "503 transfer resumes same session without duplicate upload; object cleanup succeeds"
        : "hash approval, deployment gate, deletion/edit locks and one upload verified",
    );
  }
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/extensions.json",
    JSON.stringify(
      {
        checks,
        providers: "local Google HTTP simulation + real local MinIO",
        publicUploads: 0,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: checks.length, checks }));
} finally {
  await db.publication.deleteMany({ where: { jobId: { in: ids } } });
  await db.videoJob.deleteMany({ where: { id: { in: ids } } });
  for (const id of ids) {
    await deleteObjects("jobs/" + id + "/");
    await rm("output/jobs/" + id, { recursive: true, force: true });
  }
  for (const id of assets) {
    const asset = await db.mediaAsset.findUnique({ where: { id } });
    if (asset) await deleteObjects(asset.objectKey);
  }
  await db.mediaAsset.deleteMany({ where: { id: { in: assets } } });
  await db.providerAccount.deleteMany({ where: { id: { in: accounts } } });
  if (connectionId)
    await db.youtubeConnection.delete({ where: { id: connectionId } });
  if (channelId) await db.youtubeChannel.delete({ where: { id: channelId } });
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  const redis = queue.opts.connection;
  await queue.close();
  if (redis instanceof Redis) await redis.quit();
  await db.$disconnect();
}
