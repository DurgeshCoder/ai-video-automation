import { putBytes, storageEnabled } from "../integrations/storage";
import { streamObject } from "../integrations/object-response";
import express, { Router } from "express";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
export const assetsRouter = Router();
export async function normalizeLogo(input: Buffer) {
  const signature = input.subarray(0, 12);
  if (
    !(
      signature
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      (signature[0] === 255 && signature[1] === 216 && signature[2] === 255) ||
      (signature.toString("ascii", 0, 4) === "RIFF" &&
        signature.toString("ascii", 8, 12) === "WEBP")
    )
  )
    throw new Error("invalid_logo");
  const image = sharp(input, {
    limitInputPixels: 16_000_000,
    failOn: "warning",
  });
  const metadata = await image.metadata();
  if (
    !["png", "jpeg", "webp"].includes(metadata.format ?? "") ||
    (metadata.pages ?? 1) > 1
  )
    throw new Error("invalid_logo");
  return image
    .rotate()
    .resize({
      width: 1024,
      height: 1024,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
}
assetsRouter.post(
  "/assets/logo",
  express.raw({
    type: ["image/png", "image/jpeg", "image/webp"],
    limit: "5mb",
    inflate: false,
  }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      res.status(400).json({ error: "use_png_jpeg_or_webp" });
      return;
    }
    let output: Buffer;
    try {
      output = await normalizeLogo(req.body);
    } catch {
      res
        .status(400)
        .json({ error: "invalid_logo_use_static_image_under_16_megapixels" });
      return;
    }
    const hash = createHash("sha256").update(output).digest("hex");
    const root = path.resolve("public/uploads");
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, hash + ".png"), output, {
      flag: "wx",
    }).catch((e) => {
      if (e.code !== "EEXIST") throw e;
    });
    if (storageEnabled())
      await putBytes("assets/logos/" + hash + ".png", output, "image/png");
    res.status(201).json({
      path: `uploads/${hash}.png`,
      previewUrl: `/v1/assets/logos/${hash}.png`,
    });
  },
);
assetsRouter.get("/assets/logos/:file", async (req, res) => {
  const name = req.params.file;
  if (!/^[a-f0-9]{64}\.png$/.test(name)) {
    res.status(404).json({ error: "asset_not_found" });
    return;
  }
  if (storageEnabled()) {
    try {
      await streamObject("assets/logos/" + name, req, res, "image/png");
      return;
    } catch (e) {
      if (
        !["NoSuchKey", "NotFound"].includes((e as { code?: string }).code ?? "")
      )
        throw e;
    }
  }
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(name, { root: path.resolve("public/uploads") }, (err) => {
    if (err && !res.headersSent)
      res.status(404).json({ error: "asset_not_found" });
  });
});
