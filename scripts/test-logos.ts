import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";
import { db, queue } from "../src/server/runtime";
const base = process.env.API_BASE_URL ?? "http://api:3000",
  auth = { Authorization: `Bearer ${process.env.API_TOKEN}` };
const bytes = await sharp({
  create: {
    width: 96,
    height: 96,
    channels: 4,
    background: { r: 37, g: 99, b: 235, alpha: 1 },
  },
})
  .png()
  .toBuffer();
let id: string | undefined;
const checks: string[] = [];
try {
  assert.equal(
    (
      await fetch(base + "/v1/assets/logo", {
        method: "POST",
        headers: { "Content-Type": "image/png" },
        body: bytes,
      })
    ).status,
    401,
  );
  checks.push("upload requires authentication");
  const r = await fetch(base + "/v1/assets/logo", {
    method: "POST",
    headers: { ...auth, "Content-Type": "image/png" },
    body: bytes,
  });
  assert.equal(r.status, 201);
  const asset = await r.json();
  assert.match(asset.path, /^uploads\/[a-f0-9]{64}\.png$/);
  checks.push("valid raster upload returns immutable asset path");
  const png = await fetch(base + asset.previewUrl, { headers: auth });
  assert.equal(png.status, 200);
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.equal(
    (await sharp(Buffer.from(await png.arrayBuffer())).metadata()).width,
    96,
  );
  assert.equal((await fetch(base + asset.previewUrl)).status, 401);
  checks.push("preview decodes and remains authenticated");
  const duplicate = await fetch(base + "/v1/assets/logo", {
    method: "POST",
    headers: { ...auth, "Content-Type": "image/png" },
    body: bytes,
  });
  assert.equal((await duplicate.json()).path, asset.path);
  checks.push("same image reuses content-addressed asset");
  for (const [type, body] of [
    ["image/svg+xml", "<svg/>"],
    ["image/png", "not a PNG"],
  ])
    assert.equal(
      (
        await fetch(base + "/v1/assets/logo", {
          method: "POST",
          headers: { ...auth, "Content-Type": type },
          body,
        })
      ).status,
      400,
    );
  checks.push("unsupported and spoofed image data rejected");
  assert.equal(
    (
      await fetch(base + "/v1/assets/logo", {
        method: "POST",
        headers: { ...auth, "Content-Type": "image/png" },
        body: Buffer.alloc(5 * 1024 * 1024 + 1),
      })
    ).status,
    413,
  );
  checks.push("oversized upload rejected");
  assert.equal(
    (await fetch(base + "/v1/assets/logos/not-a-hash.png", { headers: auth }))
      .status,
    404,
  );
  checks.push("arbitrary asset names rejected");
  const profile = await fetch(base + "/v1/brands", {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Logo verification",
      config: { brand: { logo: asset.path } },
    }),
  });
  assert.equal(profile.status, 201);
  const brand = await profile.json();
  id = brand.id;
  assert.equal(brand.config.brand.logo, asset.path);
  checks.push("uploaded logo persists in validated brand config");
  await mkdir("output/checks", { recursive: true });
  await writeFile(
    "output/checks/logos.json",
    JSON.stringify({ passed: true, asset, checks }, null, 2),
  );
  await writeFile("output/logo-upload-fixture.png", bytes);
  console.log(JSON.stringify({ passed: checks.length }));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (id) await db.brandProfile.delete({ where: { id } });
  await queue.close();
  await db.$disconnect();
  process.exit(process.exitCode ?? 0);
}
