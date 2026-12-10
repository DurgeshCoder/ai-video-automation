import { test } from "node:test";
import assert from "node:assert/strict";
import { captionDisplayWords } from "../src/domain/captions";
import { StoryboardSchema, RenderDataSchema } from "../src/domain/storyboard";
import { validatePresentation } from "../src/generation/presentation";
import { DraftSchema } from "../src/generation/contracts";

const narration = "यह cache तेज़ है।";
const captionWords = ["Yeh", "cache", "tez", "hai."];
const scene = {
  id: "test",
  type: "title",
  title: "Fast cache",
  subtitle: "Memory lookup",
  narration,
  captionWords,
  hero: { title: "CACHE", symbol: "network", cards: [] },
};
const storyboard = {
  version: 1,
  topic: "Caching",
  channel: "Example",
  scenes: [scene],
};
const aligned = narration
  .split(" ")
  .map((text, i) => ({ text, start: i, end: i + 0.5 }));
test("Roman captions preserve exact speech words, timestamps and pauses", () => {
  const before = JSON.stringify(aligned);
  assert.deepEqual(
    captionDisplayWords(narration, captionWords, aligned),
    captionWords,
  );
  assert.equal(JSON.stringify(aligned), before);
  assert.deepEqual(
    captionDisplayWords(narration, undefined, aligned),
    narration.split(" "),
  );
});
test("caption mismatch cannot silently shift word highlights", () => {
  assert.throws(() => captionDisplayWords(narration, ["Wrong"], aligned));
  assert.throws(() =>
    captionDisplayWords(narration, captionWords, [
      { text: "different", start: 0, end: 1 },
      ...aligned.slice(1),
    ]),
  );
  assert(
    !StoryboardSchema.safeParse({
      ...storyboard,
      scenes: [{ ...scene, captionWords: ["Yeh cache", "tez", "hai"] }],
    }).success,
  );
  assert(
    !StoryboardSchema.safeParse({
      ...storyboard,
      scenes: [{ ...scene, captionWords: ["यह", "cache", "tez", "hai"] }],
    }).success,
  );
});
test("prepared data rejects incompatible caption alignment before render", () => {
  const data = {
    storyboard,
    config: {},
    tracks: [
      {
        sceneId: "test",
        audio: "audio/test.wav",
        durationSeconds: 4,
        provider: "elevenlabs",
        timing: "aligned",
        words: aligned,
      },
    ],
  };
  assert(RenderDataSchema.safeParse(data).success);
  assert(
    !RenderDataSchema.safeParse({
      ...data,
      tracks: [{ ...data.tracks[0], words: aligned.slice(1) }],
    }).success,
  );
});
test("generated presentation rejects native display text and missing hero/captions", () => {
  const draft = DraftSchema.parse({
    storyboard,
    seo: { title: "Caching", description: "Example", tags: ["cache"] },
    reviewNotes: [],
  });
  assert.equal(validatePresentation(draft), draft);
  for (const patch of [
    { title: "तेज़ cache" },
    { hero: undefined },
    { captionWords: undefined },
  ]) {
    const invalid = DraftSchema.parse({
      ...draft,
      storyboard: { ...storyboard, scenes: [{ ...scene, ...patch }] },
    });
    assert.throws(() => validatePresentation(invalid));
  }
});
