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
  assert.equal(t[0].durationInFrames, 43);
  for (let i = 1; i < t.length; i++)
    assert.equal(t[i].from, t[i - 1].from + t[i - 1].durationInFrames);
  assert.equal(totalFrames(d), 258);
});
test("invalid audio durations rejected", () => {
  for (const durationSeconds of [0, -1, NaN, Infinity]) {
    const d = makeData();
    d.tracks[0].durationSeconds = durationSeconds;
    assert.equal(RenderDataSchema.safeParse(d).success, false);
  }
});
test("text pointCues, code lineCues and feature cues validate order and bounds", () => {
  const valid = {
    version: 1,
    topic: "Cues",
    channel: "Test",
    scenes: [
      {
        id: "pts",
        type: "text",
        title: "Points",
        narration: "First check input then save state.",
        points: ["Check input", "Save state"],
        pointCues: ["First check", "then save"],
      },
      {
        id: "cd",
        type: "code",
        title: "Code",
        narration: "Line one sets key, line two returns value.",
        code: "const k = 'a';\nreturn k;",
        lineCues: [
          { line: 1, cue: "Line one" },
          { line: 2, cue: "line two" },
        ],
        note: "Demo",
      },
      {
        id: "ft",
        type: "features",
        title: "Features",
        narration: "Fast reads and low memory.",
        items: [
          { icon: "+", feature: "Speed", benefit: "Sub-ms", cue: "Fast reads" },
          { icon: "+", feature: "Size", benefit: "Compact", cue: "low memory" },
        ],
      },
    ],
  };
  assert.equal(StoryboardSchema.safeParse(valid).success, true);

  const badLine = structuredClone(valid);
  (badLine.scenes[1] as any).lineCues[1].line = 5;
  assert.equal(StoryboardSchema.safeParse(badLine).success, false);

  const badOrder = structuredClone(valid);
  (badOrder.scenes[0] as any).pointCues = ["then save", "First check"];
  assert.equal(StoryboardSchema.safeParse(badOrder).success, false);

  const partialFeature = structuredClone(valid);
  delete (partialFeature.scenes[2] as any).items[1].cue;
  assert.equal(StoryboardSchema.safeParse(partialFeature).success, false);
});
