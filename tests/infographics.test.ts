import { test } from "node:test";
import assert from "node:assert/strict";
import { StoryboardSchema } from "../src/domain/storyboard";
import { VideoConfigSchema } from "../src/domain/config";
import {
  infographicTiming,
  infographicState,
} from "../src/domain/infographics";
import { fromWire } from "../src/generation/wire-schema";

const scene = {
  id: "flow",
  type: "text",
  title: "Processing",
  narration: "Input arrives. Context matters. Output follows.",
  points: ["Input", "Context", "Output"],
  pointCues: ["Input", "Context", "Output"],
  variant: "pipeline",
};
const storyboard = {
  version: 1,
  topic: "Processing",
  channel: "Example",
  scenes: [scene],
};
test("infographic variants round-trip and reject unsupported selectors", () => {
  assert.equal(
    StoryboardSchema.parse(storyboard).scenes[0].variant,
    "pipeline",
  );
  assert.equal(
    VideoConfigSchema.parse({
      templates: { text: "pipeline", comparison: "spotlight" },
    }).templates.comparison,
    "spotlight",
  );
  assert.equal(
    StoryboardSchema.safeParse({
      ...storyboard,
      scenes: [{ ...scene, variant: "execute-code" }],
    }).success,
    false,
  );
});
test("pipeline anchors respect pauses, exact boundaries and final hold", () => {
  const plan = infographicTiming(
    3,
    scene.pointCues,
    10,
    [
      { text: "Input", start: 1, end: 2 },
      { text: "Context", start: 4, end: 5 },
      { text: "Output", start: 8, end: 9 },
    ],
    "aligned",
  );
  assert.equal(plan.source, "aligned");
  assert.equal(infographicState(plan.steps, 0.9).index, -1);
  assert.equal(infographicState(plan.steps, 4).index, 1);
  assert.deepEqual(infographicState(plan.steps, 12), { index: 2, progress: 1 });
  const fallback = infographicTiming(3, undefined, 9);
  assert.equal(fallback.source, "estimated");
  assert.equal(fallback.steps.length, 3);
  assert.equal(infographicState(fallback.steps, 3).index, 1);
});
test("comparison cue count and narration order are validated", () => {
  const comparison = {
    id: "contrast",
    type: "comparison",
    title: "Tradeoffs",
    narration: "Speed first. Freshness next.",
    columns: ["Cache", "Database"],
    rows: [
      { criterion: "Speed", left: "Memory lookup", right: "Query work" },
      { criterion: "Freshness", left: "May be stale", right: "Source record" },
    ],
    rowCues: ["Speed", "Freshness"],
    variant: "spotlight",
  };
  assert(
    StoryboardSchema.safeParse({ ...storyboard, scenes: [comparison] }).success,
  );
  for (const rowCues of [
    ["Speed"],
    ["Freshness", "Speed"],
    ["Missing", "Freshness"],
  ])
    assert(
      !StoryboardSchema.safeParse({
        ...storyboard,
        scenes: [{ ...comparison, rowCues }],
      }).success,
    );
});
test("structured wire output preserves pipeline selection and cues", () => {
  const result = fromWire({
    storyboard: {
      ...storyboard,
      scenes: [
        {
          ...scene,
          sectionLabel: "",
          captionWords: null,
          highlightWords: [],
          timer: null,
        },
      ],
    },
    seo: {
      title: "Processing",
      description: "Illustration",
      tags: ["processing"],
    },
    reviewNotes: [],
  });
  assert.equal(
    StoryboardSchema.parse(result.storyboard).scenes[0].variant,
    "pipeline",
  );
});
