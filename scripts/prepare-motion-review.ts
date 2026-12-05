import { readFile, writeFile, mkdir } from "node:fs/promises";
import { RenderDataSchema } from "../src/domain/storyboard";
import { VideoConfigSchema } from "../src/domain/config";
import { diagramTiming } from "../src/domain/motion-timing";
const input = RenderDataSchema.parse(
  JSON.parse(await readFile("output/redis-engagement.prepared.json", "utf8")),
);
const cues: Record<string, string[]> = {
  "redis-miss": ["पहली request", "अब database"],
  "redis-hit": ["अगली request", "App cached"],
};
const indices = input.storyboard.scenes
  .map((s, i) => (s.id in cues ? i : -1))
  .filter((i) => i >= 0);
const scenes = indices.map((i) => input.storyboard.scenes[i]);
for (const scene of scenes) {
  if (scene.type !== "diagram") throw Error("Expected diagram");
  scene.edges.forEach((edge, i) => {
    edge.cue = cues[scene.id][i];
  });
}
const props = RenderDataSchema.parse({
  ...input,
  storyboard: { ...input.storyboard, scenes },
  tracks: indices.map((i) => input.tracks[i]),
});
props.config.motion.diagramStyle = "focus";
const audit = scenes.map((scene, i) => {
  if (scene.type !== "diagram") throw Error("Expected diagram");
  const track = props.tracks[i];
  const plan = diagramTiming(
    scene,
    track.durationSeconds,
    track.words,
    track.timing,
  );
  if (plan.source !== "aligned") throw Error(plan.reason);
  return { sceneId: scene.id, ...plan };
});
await mkdir("output/production-motion", { recursive: true });
await writeFile(
  "output/production-motion/short.prepared.json",
  JSON.stringify(props, null, 2),
);
await writeFile(
  "output/production-motion/landscape.prepared.json",
  JSON.stringify(
    {
      ...props,
      config: VideoConfigSchema.parse(
        JSON.parse(await readFile("config/minimal.json", "utf8")),
      ),
    },
    null,
    2,
  ),
);
await writeFile(
  "output/production-motion/alignment.json",
  JSON.stringify(audit, null, 2),
);
console.log(JSON.stringify(audit));
