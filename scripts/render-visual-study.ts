import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { bundle } from "@remotion/bundler";
import {
  selectComposition,
  renderMedia,
  renderStill,
} from "@remotion/renderer";
import { execFileSync } from "node:child_process";
const dir = path.resolve(
  process.env.VISUAL_STUDY_OUTPUT_DIR || "output/visual-study-motion-v2",
);
await mkdir(dir, { recursive: true });
const serveUrl = await bundle({
  entryPoint: path.resolve("src/video/experimental/index.tsx"),
  publicDir: path.resolve("public"),
});
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE;
for (const format of ["Short", "Landscape"]) {
  const composition = await selectComposition({
    serveUrl,
    id: `Study${format}`,
    browserExecutable,
  });
  await writeFile(
    path.join(dir, `${format}.props.json`),
    JSON.stringify(composition.props, null, 2),
  );
  for (const frame of [6, 45, 105, 180, 205, 216, 285, 345, 405, 465, 555]) {
    await renderStill({
      serveUrl,
      composition,
      browserExecutable,
      frame,
      output: path.join(dir, `${format}-${frame}.png`),
    });
  }
  if (format === "Short") {
    const outputLocation = path.join(dir, "langchain-langgraph-preview.mp4");
    await renderMedia({
      serveUrl,
      composition,
      browserExecutable,
      codec: "h264",
      pixelFormat: "yuv420p",
      outputLocation,
      concurrency: 2,
      onProgress: ({ progress }) => {
        if (Math.round(progress * 100) % 20 === 0) process.stdout.write(".");
      },
    });
    execFileSync(
      "ffmpeg",
      ["-v", "error", "-i", outputLocation, "-f", "null", "-"],
      { stdio: "inherit" },
    );
    const probe = execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_name,width,height,r_frame_rate:format=duration",
        "-of",
        "json",
        outputLocation,
      ],
      { encoding: "utf8" },
    );
    await writeFile(path.join(dir, "probe.json"), probe);
    console.log(probe);
  }
}
console.log(
  "Visual study render and frame checks generated. Silent preview; no provider calls.",
);
