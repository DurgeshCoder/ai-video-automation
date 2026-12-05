import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { normalizeLogo } from "../src/server/admin/assets";
test("logos normalize to bounded PNG with transparency preserved", async () => {
  const input = await sharp({
    create: {
      width: 1500,
      height: 750,
      channels: 4,
      background: { r: 20, g: 80, b: 240, alpha: 0.5 },
    },
  })
    .webp()
    .toBuffer();
  const output = await normalizeLogo(input);
  const m = await sharp(output).metadata();
  assert.equal(m.format, "png");
  assert.equal(m.width, 1024);
  assert.equal(m.height, 512);
  assert.equal(m.hasAlpha, true);
  assert.equal(m.exif, undefined);
});
test("logos reject SVG, corrupt data and truncated PNG", async () => {
  for (const input of [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    Buffer.from("invalid"),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  ])
    await assert.rejects(normalizeLogo(input));
});
test("oversized decoded images are rejected", async () => {
  const input = await sharp({
    create: { width: 4001, height: 4000, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await assert.rejects(normalizeLogo(input));
});
