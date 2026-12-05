import { parseArgs } from "node:util";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { RenderDataSchema } from "../src/domain/storyboard";
import { VideoConfigSchema } from "../src/domain/config";
export function options() {
  return parseArgs({
    allowPositionals: true,
    options: {
      preview: { type: "boolean", default: false },
      provider: { type: "string" },
      input: { type: "string" },
      config: { type: "string" },
      output: { type: "string" },
      "reuse-audio": { type: "boolean", default: false },
    },
  });
}
export async function loadRenderData(
  input = "public/redis.prepared.json",
  config = "config/video.json",
) {
  const raw = JSON.parse(await readFile(input, "utf8"));
  return RenderDataSchema.parse({
    ...raw,
    config: VideoConfigSchema.parse(JSON.parse(await readFile(config, "utf8"))),
  });
}
export async function localAsset(asset: string) {
  const root = await realpath("public");
  const resolved = await realpath(path.resolve(root, asset));
  if (!resolved.startsWith(root + path.sep))
    throw new Error(`Asset escapes public directory: ${asset}`);
  return resolved;
}
