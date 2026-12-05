import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill } from "@remotion/renderer";
import { RenderDataSchema } from "../src/domain/storyboard";
import { reviewFrames } from "../src/domain/review";
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    input: { type: "string" },
    baseline: { type: "string" },
    "update-baseline": { type: "boolean", default: false },
  },
});
const format = positionals[0];
assert(
  format === "short" || format === "landscape",
  "Specify short or landscape",
);
assert(values.input, "--input must be a resolved .props.json");
assert(values.baseline, "--baseline is required");
const inputProps = RenderDataSchema.parse(
  JSON.parse(await readFile(values.input, "utf8")),
);
const serveUrl = await bundle({
  entryPoint: path.resolve("src/video/index.ts"),
  publicDir: path.resolve("public"),
});
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
const composition = await selectComposition({
  serveUrl,
  id: format === "short" ? "VideoShort" : "VideoLandscape",
  inputProps,
  browserExecutable,
});
const metadata = {
  format,
  width: composition.width,
  height: composition.height,
  propsHash: createHash("sha256")
    .update(JSON.stringify(inputProps))
    .digest("hex"),
  platform: process.platform,
  arch: process.arch,
};
await mkdir("output/regression", { recursive: true });
const images: Record<string, string> = {};
for (const item of reviewFrames(inputProps)) {
  const output = `output/regression/${format}-${item.label}.png`;
  await renderStill({
    serveUrl,
    composition,
    inputProps,
    browserExecutable,
    frame: item.frame,
    output,
  });
  const pixels = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", output, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
    { maxBuffer: 32 * 1024 * 1024 },
  );
  images[item.label] = createHash("sha256").update(pixels).digest("hex");
}
const result = { metadata, images };
if (values["update-baseline"]) {
  await mkdir(path.dirname(values.baseline), { recursive: true });
  await writeFile(values.baseline, JSON.stringify(result, null, 2));
  console.log(
    `Wrote ${Object.keys(images).length} frame baselines. Review output/regression before accepting changes.`,
  );
} else {
  const expected = JSON.parse(await readFile(values.baseline, "utf8"));
  assert.deepEqual(
    result,
    expected,
    "Visual regression detected. Inspect output/regression; update baseline only after reviewing intentional changes.",
  );
  console.log(
    `PASS: ${Object.keys(images).length} pixel-exact frames (${format})`,
  );
}
