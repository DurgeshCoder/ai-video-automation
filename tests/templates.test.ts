import { test } from "node:test";
import assert from "node:assert/strict";
import showcase from "../samples/showcase.json";
import {
  SceneSchema,
  StoryboardSchema,
  RenderDataSchema,
  quizState,
  quizTiming,
  sceneDuration,
  timeline,
} from "../src/domain/storyboard";
const storyboard = StoryboardSchema.parse(showcase);
const quiz = storyboard.scenes.find((s) => s.type === "quiz")!;
if (quiz.type !== "quiz") throw new Error("Missing quiz fixture");
test("showcase exercises all eight scene types", () =>
  assert.equal(new Set(storyboard.scenes.map((s) => s.type)).size, 8));
test("quiz rejects invalid answer indexes and duplicate choices", () => {
  for (const change of [
    { answerIndex: -1 },
    { answerIndex: 4 },
    { answerIndex: 1.5 },
    { options: ["Same", "same"] },
  ])
    assert.equal(SceneSchema.safeParse({ ...quiz, ...change }).success, false);
});
test("quiz countdown uses actual seconds after narration and reveals at exact boundary", () => {
  const timing = quizTiming(quiz, 2.01);
  assert.equal(timing.countdownStart, 76);
  assert.equal(timing.revealStart, 226);
  assert.equal(quizState(quiz, 2.01, 75).phase, "question");
  assert.deepEqual(
    [quizState(quiz, 2.01, 76).phase, quizState(quiz, 2.01, 76).remaining],
    ["countdown", 5],
  );
  assert.equal(quizState(quiz, 2.01, 225).remaining, 1);
  assert.equal(quizState(quiz, 2.01, 226).phase, "answer");
  assert.equal(quizState(quiz, 2.01, 226).remaining, 0);
  assert.equal(sceneDuration(quiz, 2.01), 400);
});
test("quiz timing follows a long narration without truncation", () => {
  const t = quizTiming(quiz, 42.5);
  assert(t.countdownStart > 42.5 * 30);
  assert(t.durationInFrames > t.revealStart + quiz.revealSeconds * 30);
});
test("timeline remains contiguous across extended quiz scene", () => {
  const data = RenderDataSchema.parse({
    storyboard,
    tracks: storyboard.scenes.map((s) => ({
      sceneId: s.id,
      audio: `audio/${s.id}.wav`,
      durationSeconds: 2,
      provider: "local-mock",
      timing: "estimated",
    })),
  });
  const entries = timeline(data);
  for (let i = 1; i < entries.length; i++)
    assert.equal(
      entries[i].from,
      entries[i - 1].from + entries[i - 1].durationInFrames,
    );
});
test("comparison rejects identical technologies and excessive rows", () => {
  const s = storyboard.scenes.find((s) => s.type === "comparison")!;
  if (s.type !== "comparison") return;
  assert.equal(
    SceneSchema.safeParse({ ...s, columns: ["Redis", "redis"] }).success,
    false,
  );
  assert.equal(
    SceneSchema.safeParse({ ...s, rows: [...s.rows, s.rows[0]] }).success,
    false,
  );
});
test("features and quiz enforce visible content bounds", () => {
  const s = storyboard.scenes.find((s) => s.type === "features")!;
  if (s.type !== "features") return;
  assert.equal(
    SceneSchema.safeParse({
      ...s,
      items: [{ icon: "+", feature: "Feature", benefit: "x".repeat(81) }],
    }).success,
    false,
  );
  assert.equal(
    SceneSchema.safeParse({ ...quiz, countdownSeconds: 0 }).success,
    false,
  );
  assert.equal(
    SceneSchema.safeParse({ ...quiz, question: "x".repeat(97) }).success,
    false,
  );
});

test("layout fitting refuses unreadable shrinkage instead of clipping", async () => {
  const { fitContent } = await import("../src/domain/layout");
  assert.equal(fitContent(750, 600), 1);
  assert.equal(fitContent(750, 900), 750 / 900);
  assert.throws(() => fitContent(750, 1000), /readable layout/);
  assert.throws(() => fitContent(0, 100));
});
