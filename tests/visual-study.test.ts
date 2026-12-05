import test from "node:test";
import assert from "node:assert/strict";
import sample from "../samples/langchain-visual-study.json";
import { VisualStudySchema } from "../src/domain/visual-study";

test("visual study rejects broken graphs and overlapping animation steps", () => {
  const parsed = VisualStudySchema.parse(sample);
  assert.equal(
    parsed.scenes.reduce((sum, scene) => sum + scene.duration, 0),
    20,
  );
  const broken = structuredClone(sample);
  broken.scenes[0].steps[0].to = "missing";
  assert.equal(VisualStudySchema.safeParse(broken).success, false);
  const overlapping = structuredClone(sample);
  overlapping.scenes[0].steps[1].start = 1;
  assert.equal(VisualStudySchema.safeParse(overlapping).success, false);
});

test("visual study rejects steps outside their scene and duplicate nodes", () => {
  const overrun = structuredClone(sample);
  overrun.scenes[0].steps[3].end = 8;
  assert.equal(VisualStudySchema.safeParse(overrun).success, false);
  const duplicate = structuredClone(sample);
  duplicate.scenes[0].nodes[1].id = duplicate.scenes[0].nodes[0].id;
  assert.equal(VisualStudySchema.safeParse(duplicate).success, false);
});
