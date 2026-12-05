import { matchesJobRequestHash } from "../src/server/request-hash";
import test from "node:test";
import assert from "node:assert/strict";
import { StoryboardSchema } from "../src/domain/storyboard";
import { diagramTiming } from "../src/domain/motion-timing";
import { createHash } from "node:crypto";
import { JobRequestSchema, stableJson } from "../src/server/contracts";
test("pre-upgrade idempotency survives omitted motion default, but explicit changes conflict", () => {
  const request = JobRequestSchema.parse({
    generation: { topic: "Cache flow" },
    config: {},
  });
  const legacy = structuredClone(request) as any;
  delete legacy.config.motion.diagramStyle;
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
