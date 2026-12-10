import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  selectComposition,
  renderMedia,
  renderStill,
} from "@remotion/renderer";
import { reviewFrames } from "../src/domain/review";
import { diagramTiming } from "../src/domain/motion-timing";
import { infographicTiming } from "../src/domain/infographics";
import { validateLayoutBounds } from "../src/domain/layout";
import { sceneDuration } from "../src/domain/storyboard";
import { options, loadRenderData, localAsset } from "./options";
import { resolveVideoBundle } from "./video-bundle";
const { values, positionals } = options();
const format = positionals[0] ?? "short";
if (!["short", "landscape"].includes(format))
  throw new Error("Format must be short or landscape");
const jobId = randomUUID();
const jobPath = `output/job-${jobId}.json`;
await mkdir("output", { recursive: true });
async function status(state: string, details: Record<string, unknown> = {}) {
  const entry = {
    jobId,
    state,
    format,
    updatedAt: new Date().toISOString(),
    ...details,
  };
  await writeFile(jobPath + ".tmp", JSON.stringify(entry, null, 2));
  await rename(jobPath + ".tmp", jobPath);
  console.log(JSON.stringify(entry));
}
try {
  await status("validating");
  const inputProps = await loadRenderData(values.input, values.config);
  validateLayoutBounds(
    inputProps.storyboard,
    format as "short" | "landscape",
    inputProps.config.layout.contentScale,
  );
  const assets = [
    inputProps.config.brand.logo,
    ...inputProps.storyboard.scenes.flatMap((s) =>
      s.type === "title" || s.type === "outro" ? [s.hero?.image] : [],
    ),
  ].filter((a): a is string => !!a);
  for (const asset of assets) await localAsset(asset);
  for (const t of inputProps.tracks) {
    const file = await localAsset(t.audio);
    await readFile(file);
    const measured = Number(
      execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "default=nw=1:nk=1",
          file,
        ],
        { encoding: "utf8" },
      ).trim(),
    );
    if (
      !Number.isFinite(measured) ||
      Math.abs(measured - t.durationSeconds) > 1 / 30
    )
      throw new Error(
        `Audio duration changed for ${t.sceneId}; regenerate prepared data.`,
      );
  }
  await status("bundling");
  const serveUrl = await resolveVideoBundle();
  const id = format === "short" ? "VideoShort" : "VideoLandscape";
  const browserExecutable =
    process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
  const composition = await selectComposition({
    serveUrl,
    id,
    inputProps,
    browserExecutable,
  });
  const outputLocation = values.output ?? `output/redis-${format}.mp4`;
  if (!outputLocation.endsWith(".mp4"))
    throw new Error("Output must end in .mp4");
  await mkdir(path.dirname(outputLocation), { recursive: true });
  const prefix = outputLocation.slice(0, -4);
  await writeFile(`${prefix}.props.json`, JSON.stringify(inputProps, null, 2));
  await writeFile(
    `${prefix}.infographics.json`,
    JSON.stringify(
      inputProps.storyboard.scenes.flatMap<
        ReturnType<typeof infographicTiming> & {
          sceneId: string;
          variant: string;
        }
      >((scene, i) => {
        const variant =
          scene.variant ??
          (scene.type === "text"
            ? inputProps.config.templates.text
            : scene.type === "comparison"
              ? inputProps.config.templates.comparison
              : undefined);
        const track = inputProps.tracks[i];
        if (scene.type === "text" && variant === "pipeline" && !scene.timer)
          return [
            {
              sceneId: scene.id,
              variant,
              ...infographicTiming(
                scene.points.length,
                scene.pointCues,
                track.durationSeconds,
                track.words,
                track.timing,
              ),
            },
          ];
        if (scene.type === "comparison" && variant === "spotlight")
          return [
            {
              sceneId: scene.id,
              variant,
              ...infographicTiming(
                scene.rows.length,
                scene.rowCues,
                track.durationSeconds,
                track.words,
                track.timing,
              ),
            },
          ];
        return [];
      }),
      null,
      2,
    ),
  );
  await writeFile(
    `${prefix}.motion.json`,
    JSON.stringify(
      inputProps.storyboard.scenes.flatMap((scene, i) =>
        scene.type === "diagram"
          ? [
              {
                sceneId: scene.id,
                style: inputProps.config.motion.diagramStyle,
                enabled: inputProps.config.motion.enabled,
                ...(inputProps.config.motion.diagramStyle === "classic"
                  ? {
                      source: "estimated",
                      reason: "Classic renderer uses equal frame slots",
                      steps: scene.edges.map((_, j) => {
                        const span =
                          (sceneDuration(
                            scene,
                            inputProps.tracks[i].durationSeconds,
                          ) -
                            25) /
                          scene.edges.length;
                        return {
                          start: (15 + j * span) / 30,
                          end: (15 + (j + 1) * span) / 30,
                        };
                      }),
                    }
                  : diagramTiming(
                      scene,
                      inputProps.tracks[i].durationSeconds,
                      inputProps.tracks[i].words,
                      inputProps.tracks[i].timing,
                    )),
              },
            ]
          : [],
      ),
      null,
      2,
    ),
  );
  await status("rendering", { frames: composition.durationInFrames });
  let last = -1;
  await renderMedia({
    serveUrl,
    composition,
    inputProps,
    codec: "h264",
    audioCodec: "aac",
    pixelFormat: "yuv420p",
    outputLocation: outputLocation + ".tmp.mp4",
    concurrency: 2,
    browserExecutable,
    onProgress: ({ progress }) => {
      const p = Math.floor(progress * 10) * 10;
      if (p !== last) {
        last = p;
        console.log(JSON.stringify({ jobId, progress: p }));
      }
    },
  });
  await rename(outputLocation + ".tmp.mp4", outputLocation);
  for (const snapshot of reviewFrames(inputProps))
    await renderStill({
      serveUrl,
      composition,
      inputProps,
      frame: snapshot.frame,
      output: `${prefix}-${snapshot.label}.png`,
      browserExecutable,
    });
  const hash = createHash("sha256")
    .update(await readFile(outputLocation))
    .digest("hex");
  await status("completed", {
    outputLocation,
    sha256: hash,
    frames: composition.durationInFrames,
    fps: composition.fps,
    width: composition.width,
    height: composition.height,
    provider: [...new Set(inputProps.tracks.map((t) => t.provider))],
    captionTiming: [...new Set(inputProps.tracks.map((t) => t.timing))],
    config: inputProps.config,
    propsSha256: createHash("sha256")
      .update(JSON.stringify(inputProps))
      .digest("hex"),
  });
} catch (error) {
  await status("failed", {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
}
