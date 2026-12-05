import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";
import { ElevenLabsProvider } from "../src/providers/elevenlabs";
if (existsSync(".env")) loadEnvFile(".env");
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { StoryboardSchema, RenderDataSchema } from "../src/domain/storyboard";
import { createHash } from "node:crypto";
import path from "node:path";
import { VideoConfigSchema } from "../src/domain/config";
import { options } from "./options";
import { LocalSpeechProvider } from "../src/providers/local-speech";
const { values } = options();
try {
  const fullStoryboard = StoryboardSchema.parse(
    JSON.parse(await readFile(values.input ?? "samples/redis.json", "utf8")),
  );
  const allScenes = fullStoryboard.scenes;
  const storyboard = values.preview
    ? { ...fullStoryboard, scenes: allScenes.slice(0, 1) }
    : fullStoryboard;
  const output = values.output ?? "public/redis.prepared.json";
  const config = VideoConfigSchema.parse(
    JSON.parse(await readFile(values.config ?? "config/video.json", "utf8")),
  );
  const previous = values["reuse-audio"]
    ? RenderDataSchema.parse(JSON.parse(await readFile(output, "utf8")))
    : undefined;
  const mode = values.provider ?? process.env.SPEECH_PROVIDER ?? "mock";
  if (!["mock", "elevenlabs"].includes(mode))
    throw new Error("Unknown speech provider");
  const provider =
    mode === "elevenlabs"
      ? new ElevenLabsProvider()
      : new LocalSpeechProvider();
  const identity =
    provider instanceof ElevenLabsProvider
      ? provider.identity
      : `local-mock:${process.platform}:165:loudnorm-v2`;
  const tracks = [];
  for (const [i, scene] of storyboard.scenes.entries()) {
    console.log(
      JSON.stringify({
        stage: "speech",
        scene: scene.id,
        provider: mode,
      }),
    );
    const context = {
      previousText: allScenes[i - 1]?.narration,
      nextText: allScenes[i + 1]?.narration,
    };
    const oldIndex =
      previous?.storyboard.scenes.findIndex(
        (s) => s.id === scene.id && s.narration === scene.narration,
      ) ?? -1;
    const cacheKey = createHash("sha256")
      .update(
        identity +
          JSON.stringify({
            text: scene.narration,
            previousText: context.previousText ?? "",
            nextText: context.nextText ?? "",
          }),
      )
      .digest("hex");
    const candidate = oldIndex >= 0 ? previous!.tracks[oldIndex] : undefined;
    const cached =
      candidate?.cacheKey === cacheKey &&
      existsSync(path.join("public", candidate.audio))
        ? candidate
        : undefined;
    const audioId = scene.id + "-" + cacheKey.slice(0, 12);
    tracks.push({
      sceneId: scene.id,
      ...(cached ?? (await provider.generate(audioId, scene.narration, context))),
      cacheKey,
    });
  }
  const data = RenderDataSchema.parse({ storyboard, tracks, config });
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(data, null, 2));
  console.log(`Prepared ${output}; speech provider: ${mode}.`);
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Speech preparation failed",
  );
  process.exitCode = 1;
}
