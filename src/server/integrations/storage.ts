import { ObjectClient } from "./s3-client";
import { readdir, stat, readFile, realpath } from "node:fs/promises";
import path from "node:path";
export const storageEnabled = () => process.env.STORAGE_DRIVER === "minio";
export const bucket = () => process.env.MINIO_BUCKET || "video-studio";
let client: ObjectClient | undefined;
export function storage() {
  if (!storageEnabled()) throw new Error("storage_not_configured");
  return (client ??= new ObjectClient());
}
export async function ensureBucket() {
  const s = storage();
  if (!(await s.bucketExists(bucket()))) {
    try {
      await s.makeBucket(bucket(), "us-east-1");
    } catch (e) {
      if (!(await s.bucketExists(bucket()))) throw e;
    }
  }
}
export async function putFile(
  key: string,
  file: string,
  mime = "application/octet-stream",
) {
  await ensureBucket();
  await storage().fPutObject(bucket(), key, file, { "Content-Type": mime });
}
export async function putBytes(key: string, data: Buffer, mime: string) {
  await ensureBucket();
  await storage().putObject(bucket(), key, data, data.length, {
    "Content-Type": mime,
  });
}
export async function archiveJob(id: string, directory: string) {
  if (!storageEnabled()) return;
  async function walk(dir: string) {
    for (const file of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, file.name);
      if (file.isSymbolicLink()) throw new Error("unsafe_archive");
      if (file.isDirectory()) await walk(full);
      else if (file.isFile()) {
        const ext = path.extname(file.name);
        const mime =
          ext === ".mp4"
            ? "video/mp4"
            : ext === ".wav"
              ? "audio/wav"
              : ext === ".png"
                ? "image/png"
                : ext === ".json"
                  ? "application/json"
                  : "application/octet-stream";
        await putFile(
          "jobs/" +
            id +
            "/" +
            path.relative(directory, full).split(path.sep).join("/"),
          full,
          mime,
        );
      }
    }
  }
  await walk(directory);
  for (const prepared of ["preview.prepared.json", "video.prepared.json"]) {
    let data: any;
    try {
      data = JSON.parse(await readFile(path.join(directory, prepared), "utf8"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw e;
    }
    for (const track of data.tracks ?? []) {
      if (!/^audio\/[a-zA-Z0-9_.-]+$/.test(track.audio))
        throw new Error("unsafe_audio_asset");
      const root = await realpath("public/audio"),
        file = await realpath(path.resolve("public", track.audio));
      if (!file.startsWith(root + path.sep))
        throw new Error("unsafe_audio_asset");
      await putFile(
        "assets/" + track.audio,
        file,
        track.audio.endsWith(".wav") ? "audio/wav" : "audio/mpeg",
      );
    }
  }
}
export async function deleteObjects(prefix: string) {
  if (!storageEnabled()) return;
  const s = storage();
  await ensureBucket();
  for await (const obj of s.listObjectsV2(bucket(), prefix, true)) {
    if (obj.name) await s.removeObject(bucket(), obj.name);
  }
}
export async function storageInfo() {
  if (!storageEnabled()) return { driver: "local", ready: false };
  try {
    await ensureBucket();
    return { driver: "minio", ready: true, bucket: bucket() };
  } catch {
    return { driver: "minio", ready: false };
  }
}
