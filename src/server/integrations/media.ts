import { streamObject } from "./object-response";
import express, { Router } from "express";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { db } from "../runtime";
import { JobId } from "../contracts";
import { normalizeMusic } from "./music";
import {
  putFile,
  storage,
  bucket,
  storageEnabled,
  storageInfo,
} from "./storage";
export const mediaRouter = Router();
mediaRouter.get("/storage", async (_req, res) => res.json(await storageInfo()));
mediaRouter.get("/media", async (_req, res) =>
  res.json({
    items: await db.mediaAsset.findMany({ orderBy: { createdAt: "desc" } }),
  }),
);
mediaRouter.post(
  "/media/music",
  express.raw({
    type: ["audio/*", "application/octet-stream"],
    limit: "30mb",
    inflate: false,
  }),
  async (req, res) => {
    if (!storageEnabled()) {
      res.status(409).json({ error: "storage_not_configured" });
      return;
    }
    const input = z
      .strictObject({
        name: z.string().trim().min(1).max(100),
        attribution: z.string().max(1500).default(""),
        licensed: z.literal("true"),
      })
      .parse(req.query);
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      res.status(400).json({ error: "audio_required" });
      return;
    }
    const temp = await mkdtemp(path.join(os.tmpdir(), "studio-music-")),
      id = randomUUID();
    try {
      const source = path.join(temp, "source"),
        dest = path.join(temp, "music.m4a");
      await writeFile(source, req.body);
      let data;
      try {
        data = await normalizeMusic(source, dest);
      } catch {
        res.status(400).json({ error: "invalid_music_max_30_minutes" });
        return;
      }
      const key = "assets/music/" + id + ".m4a";
      await putFile(key, dest, "audio/mp4");
      res.status(201).json(
        await db.mediaAsset.create({
          data: {
            id,
            kind: "music",
            name: input.name,
            objectKey: key,
            mime: "audio/mp4",
            ...data,
            attribution: input.attribution,
          },
        }),
      );
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  },
);
mediaRouter.patch(
  "/media/:id",
  express.json({ limit: "8kb" }),
  async (req, res) => {
    const id = JobId.parse(req.params.id),
      data = z.strictObject({ archived: z.boolean() }).parse(req.body);
    const row = await db.mediaAsset.updateMany({ where: { id }, data });
    if (!row.count) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.status(204).end();
  },
);
mediaRouter.get("/media/:id/content", async (req, res) => {
  const row = await db.mediaAsset.findUnique({
    where: { id: JobId.parse(req.params.id) },
  });
  if (!row) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  await streamObject(row.objectKey, req, res, row.mime);
});
