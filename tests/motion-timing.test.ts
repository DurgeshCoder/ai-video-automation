import { matchesJobRequestHash } from "../src/server/request-hash";
import test from "node:test";
import assert from "node:assert/strict";
import { StoryboardSchema } from "../src/domain/storyboard";
import {
  diagramTiming,
  textPointsTiming,
  featuresTiming,
  activeCodeLine,
} from "../src/domain/motion-timing";
import { createHash } from "node:crypto";
import { JobRequestSchema, stableJson } from "../src/server/contracts";
test("pre-upgrade idempotency survives omitted motion default, but explicit changes conflict", () => {
  const request = JobRequestSchema.parse({
    generation: { topic: "Cache flow" },
    config: {},
  });
  const legacy = structuredClone(request) as any;
  delete legacy.reviewScript;
  delete legacy.config.motion.diagramStyle;
  delete legacy.config.motion.scenePaddingFrames;
  const hash = createHash("sha256").update(stableJson(legacy)).digest("hex");
  assert(matchesJobRequestHash(hash, request, true));
  assert.equal(matchesJobRequestHash(hash, request, false), false);
  assert.equal(
    matchesJobRequestHash(
      hash,
      {
        ...request,
        generation: { ...request.generation, topic: "Changed topic" },
      },
      true,
    ),
    false,
  );
});
const raw = {
  version: 1,
  topic: "Cache flow",
  channel: "Test",
  scenes: [
    {
      id: "flow",
      type: "diagram",
      title: "Cache flow",
      narration: "पहले cache देखो। फिर database पढ़ो।",
      nodes: [
        { id: "app", label: "App" },
        { id: "cache", label: "Cache" },
      ],
      edges: [
        { from: "app", to: "cache", label: "Check", cue: "पहले cache" },
        { from: "cache", to: "app", label: "Return", cue: "फिर database" },
      ],
    },
  ],
};
function scene() {
  const s = StoryboardSchema.parse(raw).scenes[0];
  assert(s.type === "diagram");
  return s;
}
test("motion cues use aligned words including pauses and Unicode punctuation", () => {
  const result = diagramTiming(
    scene(),
    8,
    [
      { text: "पहले", start: 0.2, end: 0.7 },
      { text: "cache", start: 0.8, end: 1.1 },
      { text: "देखो।", start: 1.2, end: 2 },
      { text: "फिर", start: 4, end: 4.4 },
      { text: "database", start: 4.5, end: 5 },
      { text: "पढ़ो।", start: 5.1, end: 6 },
    ],
    "aligned",
  );
  assert.equal(result.source, "aligned");
  assert.deepEqual(result.steps, [
    { start: 0.2, end: 4 },
    { start: 4, end: 8 },
  ]);
});
test("missing or estimated alignments explicitly fall back, never claim true sync", () => {
  assert.equal(
    diagramTiming(scene(), 8, undefined, "estimated").source,
    "estimated",
  );
  assert.match(
    diagramTiming(scene(), 8, [{ text: "wrong", start: 0, end: 1 }], "aligned")
      .reason,
    /not found/,
  );
  const legacy = scene();
  legacy.edges.forEach((e) => delete e.cue);
  assert.equal(diagramTiming(legacy, 8).reason, "No complete narration cues");
});
test("partial, reversed and invented cues fail before rendering", () => {
  for (const cue of [undefined, "unknown phrase", "पहले cache"]) {
    const input = structuredClone(raw);
    (input.scenes[0].edges[1] as { cue?: string }).cue = cue;
    assert.equal(StoryboardSchema.safeParse(input).success, false);
  }
});
test("coincident timestamps cannot create zero-length animation steps", () => {
  const words = [{ text: "पहले cache फिर database", start: 1, end: 2 }];
  assert.equal(diagramTiming(scene(), 8, words, "aligned").source, "estimated");
});
test("fuzzy cue fallback matches minor transcript variation without faking misses", () => {
  const result = diagramTiming(
    scene(),
    8,
    [
      { text: "पहले", start: 0.2, end: 0.6 },
      { text: "तो", start: 0.65, end: 0.8 },
      { text: "cache", start: 0.9, end: 1.2 },
      { text: "देखो", start: 1.3, end: 1.8 },
      { text: "फिर", start: 3.5, end: 3.8 },
      { text: "सीधे", start: 3.9, end: 4.1 },
      { text: "database", start: 4.2, end: 4.8 },
    ],
    "aligned",
  );
  assert.equal(result.source, "aligned");
  assert.match(result.reason, /Fuzzy/);
  assert.deepEqual(result.steps, [
    { start: 0.2, end: 3.5 },
    { start: 3.5, end: 8 },
  ]);
});
test("text, features and code scenes sync to aligned word cues", () => {
  const sb = StoryboardSchema.parse({
    version: 1,
    topic: "Sync",
    channel: "Test",
    scenes: [
      {
        id: "txt",
        type: "text",
        title: "Points",
        narration: "First validate input then persist record.",
        points: ["Validate", "Persist"],
        pointCues: ["First validate", "then persist"],
      },
      {
        id: "cd",
        type: "code",
        title: "Code",
        narration: "Define key then return value.",
        code: "const k = 1;\nconst unused = 2;\nreturn k;",
        lineCues: [
          { line: 1, cue: "Define key" },
          { line: 3, cue: "return value" },
        ],
        note: "Demo",
      },
      {
        id: "ft",
        type: "features",
        title: "Features",
        narration: "Low latency and high throughput.",
        items: [
          { icon: "+", feature: "Fast", benefit: "Sub-ms", cue: "Low latency" },
          { icon: "+", feature: "Scale", benefit: "Many ops", cue: "high throughput" },
        ],
      },
    ],
  });
  const [txt, cd, ft] = sb.scenes;
  assert(txt.type === "text" && cd.type === "code" && ft.type === "features");
  const txtRes = textPointsTiming(
    txt,
    6,
    [
      { text: "First", start: 0.1, end: 0.4 },
      { text: "validate", start: 0.5, end: 1.0 },
      { text: "input", start: 1.1, end: 1.4 },
      { text: "then", start: 2.8, end: 3.0 },
      { text: "persist", start: 3.1, end: 3.6 },
    ],
    "aligned",
  );
  assert.equal(txtRes.source, "aligned");
  assert.equal(txtRes.steps[1].start, 2.8);

  const codeWords = [
    { text: "Define", start: 0.2, end: 0.6 },
    { text: "key", start: 0.7, end: 1.0 },
    { text: "then", start: 1.1, end: 1.3 },
    { text: "return", start: 3.2, end: 3.5 },
    { text: "value.", start: 3.6, end: 4.0 },
  ];
  assert.equal(activeCodeLine(cd, 3, 1.5, 5, codeWords, "aligned"), 0);
  assert.equal(activeCodeLine(cd, 3, 3.4, 5, codeWords, "aligned"), 2);

  const ftRes = featuresTiming(
    ft,
    5,
    [
      { text: "Low", start: 0.3, end: 0.5 },
      { text: "latency", start: 0.6, end: 1.0 },
      { text: "and", start: 1.1, end: 1.2 },
      { text: "high", start: 2.5, end: 2.8 },
      { text: "throughput.", start: 2.9, end: 3.5 },
    ],
    "aligned",
  );
  assert.equal(ftRes.source, "aligned");
  assert.equal(ftRes.steps[1].start, 2.5);
});
