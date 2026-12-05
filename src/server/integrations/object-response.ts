import type express from "express";
import { storage, bucket } from "./storage";
export async function streamObject(
  key: string,
  req: express.Request,
  res: express.Response,
  mime?: string,
) {
  const info = await storage().statObject(bucket(), key);
  let start = 0,
    end = info.size - 1;
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (
      !m ||
      (start = Number(m[1])) >= info.size ||
      (end = m[2] ? Math.min(Number(m[2]), end) : end) < start
    ) {
      res.status(416).setHeader("Content-Range", `bytes */${info.size}`);
      res.end();
      return;
    }
    res
      .status(206)
      .setHeader("Content-Range", `bytes ${start}-${end}/${info.size}`);
  }
  res.set({
    "Content-Type":
      mime || info.metaData["content-type"] || "application/octet-stream",
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const stream = await storage().getPartialObject(
    bucket(),
    key,
    start,
    end - start + 1,
  );
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}
