import { test } from "node:test";
import assert from "node:assert/strict";
import { VideoConfigSchema } from "../src/domain/config";
import { StoryboardSchema, RenderDataSchema } from "../src/domain/storyboard";
import { themeVariables } from "../src/video/DesignContext";
import sample from "../samples/redis.json";
import alternate from "../config/minimal.json";
test("diagram focus default, classic opt-out and disabled motion are preserved", () => {
  assert.equal(VideoConfigSchema.parse({}).motion.diagramStyle, "focus");
  const config = VideoConfigSchema.parse({
    motion: { enabled: false, diagramStyle: "classic" },
  });
  assert.equal(config.motion.enabled, false);
  assert.equal(config.motion.diagramStyle, "classic");
  assert.equal(
    VideoConfigSchema.safeParse({ motion: { diagramStyle: "arbitrary" } })
      .success,
    false,
  );
});
test("partial config fills defaults without replacing explicit false values", () => {
  const c = VideoConfigSchema.parse({
    layout: { showLogo: false, showBottomProgress: false },
    captions: { enabled: false },
  });
  assert.equal(c.layout.showLogo, false);
  assert.equal(c.layout.showBottomProgress, false);
  assert.equal(c.captions.enabled, false);
  assert.equal(c.templates.diagram, "triangle");
  assert.equal(c.theme.accent, "#a2ff70");
});
test("misspelled options and unknown template names fail loudly", () => {
  for (const c of [
    { layout: { showBottomProgess: false } },
    { templates: { hero: "unknown" } },
    { unexpected: true },
  ])
    assert.equal(VideoConfigSchema.safeParse(c).success, false);
});
test("reject remote and traversal assets, invalid CSS and unreasonable typography", () => {
  for (const c of [
    { brand: { logo: "../logo.svg" } },
    { brand: { logo: "https://example.com/logo.png" } },
    { theme: { accent: "red; color:blue" } },
    { captions: { fontSize: 300 } },
    { layout: { titleScale: 8 } },
  ])
    assert.equal(VideoConfigSchema.safeParse(c).success, false);
});
test("alternate theme changes the actual CSS token mapping", () => {
  const c = VideoConfigSchema.parse(alternate);
  const vars = themeVariables(c) as Record<string, string>;
  assert.equal(vars["--accent"], "#ffbf70");
  assert.equal(vars["--background"], "#15121e");
  assert.equal(c.brand.logo, "branding/dev-lab.svg");
  assert.equal(c.templates.diagram, "row");
});
test("old prepared data remains parseable and defaults to no bottom progress", () => {
  const storyboard = StoryboardSchema.parse(sample);
  const d = RenderDataSchema.parse({
    storyboard,
    tracks: storyboard.scenes.map((s) => ({
      sceneId: s.id,
      audio: `audio/${s.id}.wav`,
      durationSeconds: 5,
      provider: "local-mock",
      timing: "estimated",
    })),
  });
  assert.equal(d.config.layout.showBottomProgress, false);
});
test("non-Redis content needs no topic-specific defaults", () => {
  const d = StoryboardSchema.parse({
    version: 1,
    topic: "HTTP requests",
    channel: "API Lab",
    scenes: [
      {
        id: "intro",
        type: "title",
        title: "HTTP explained",
        subtitle: "Request and response",
        narration: "A client sends a request.",
        hero: { title: "HTTP", symbol: "code", cards: ["REQUEST", "RESPONSE"] },
        variant: "minimal",
      },
      {
        id: "body",
        type: "text",
        title: "HTTP methods",
        narration: "Get reads data.",
        points: ["GET reads", "POST creates"],
        variant: "list",
      },
    ],
  });
  assert.equal(d.scenes[0].type, "title");
  assert.equal("timer" in d.scenes[1], false);
  assert.equal(JSON.stringify(d).includes("Redis"), false);
});
test("scene variants are validated against their scene type", () => {
  const d = structuredClone(sample);
  (d.scenes[0] as any).variant = "row";
  assert.equal(StoryboardSchema.safeParse(d).success, false);
});
test("image hero requires a local image and timer requires descriptive note", () => {
  for (const change of [
    { hero: { title: "Demo", symbol: "image" } },
    { hero: { title: "Demo", symbol: "image", image: "../../etc/passwd" } },
  ]) {
    const d = structuredClone(sample);
    Object.assign(d.scenes[0], change);
    assert.equal(StoryboardSchema.safeParse(d).success, false);
  }
  const d = structuredClone(sample);
  (d.scenes[4] as any).timer.note = "";
  assert.equal(StoryboardSchema.safeParse(d).success, false);
});

test("render configuration overrides prepared branding without changing storyboard or tracks", async () => {
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const { loadRenderData } = await import("../scripts/options");
  const dir = await mkdtemp(path.join(tmpdir(), "studio-config-"));
  try {
    const storyboard = StoryboardSchema.parse(sample);
    const prepared = {
      storyboard,
      config: { brand: { channelName: "Old brand" } },
      tracks: storyboard.scenes.map((s) => ({
        sceneId: s.id,
        audio: `audio/${s.id}.wav`,
        durationSeconds: 5,
        provider: "local-mock",
        timing: "estimated",
      })),
    };
    await writeFile(path.join(dir, "input.json"), JSON.stringify(prepared));
    await writeFile(path.join(dir, "config.json"), JSON.stringify(alternate));
    const result = await loadRenderData(
      path.join(dir, "input.json"),
      path.join(dir, "config.json"),
    );
    assert.equal(result.config.brand.channelName, "Durgesh Dev Lab");
    assert.deepEqual(result.storyboard, storyboard);
    assert.deepEqual(result.tracks, prepared.tracks);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
