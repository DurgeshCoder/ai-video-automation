import { test } from "node:test";
import assert from "node:assert/strict";
import sample from "../samples/redis.json";
import {
  StoryboardSchema,
  RenderDataSchema,
  timeline,
  totalFrames,
} from "../src/domain/storyboard";
const storyboard = StoryboardSchema.parse(sample);
const makeData = () => ({
  storyboard,
  tracks: storyboard.scenes.map((s) => ({
    sceneId: s.id,
    audio: `audio/${s.id}.wav`,
    durationSeconds: 1.01,
    provider: "local-mock",
    timing: "estimated",
  })),
});
test("sample parses all implemented scene types", () =>
  assert.equal(storyboard.scenes.length, 6));
test("duplicate scene IDs rejected", () =>
  assert.equal(
    StoryboardSchema.safeParse({
      ...sample,
      scenes: [sample.scenes[0], sample.scenes[0]],
    }).success,
    false,
  ));
test("broken diagram references rejected", () => {
  const s = structuredClone(sample);
  (s.scenes[1] as any).edges[0].to = "missing";
  assert.equal(StoryboardSchema.safeParse(s).success, false);
});
test("oversize code rejected", () => {
  const s = structuredClone(sample);
  (s.scenes[3] as any).code = "x".repeat(47);
  assert.equal(StoryboardSchema.safeParse(s).success, false);
});
test("missing, reordered and unsafe audio tracks rejected", () => {
  const d = makeData();
  assert.equal(RenderDataSchema.safeParse({ ...d, tracks: [] }).success, false);
  assert.equal(
    RenderDataSchema.safeParse({ ...d, tracks: [...d.tracks].reverse() })
      .success,
    false,
  );
  d.tracks[0].audio = "../secret.wav";
  assert.equal(RenderDataSchema.safeParse(d).success, false);
});
test("timeline rounds up and has no gaps or overlap", () => {
  const d = RenderDataSchema.parse(makeData());
  const t = timeline(d);
  assert.equal(t[0].durationInFrames, 55);
  for (let i = 1; i < t.length; i++)
    assert.equal(t[i].from, t[i - 1].from + t[i - 1].durationInFrames);
  assert.equal(totalFrames(d), 330);
});
test("invalid audio durations rejected", () => {
  for (const durationSeconds of [0, -1, NaN, Infinity]) {
    const d = makeData();
    d.tracks[0].durationSeconds = durationSeconds;
    assert.equal(RenderDataSchema.safeParse(d).success, false);
  }
});
