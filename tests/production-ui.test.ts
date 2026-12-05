import test from "node:test";
import assert from "node:assert/strict";
import {
  productionTimeline,
  productionBlockers,
  applyProductionPreset,
} from "../dashboard/src/lib/production";
import { JobRequestSchema } from "../src/server/contracts";
const ready = {
  liveEnabled: true,
  openai: { configured: true, model: "configured-model" },
  elevenlabs: {
    configured: true,
    model: "configured-voice-model",
    voiceId: "configured-voice",
  },
  publishing: false,
  music: false,
};
test("timeline distinguishes queued, approval, active, failed and complete", () => {
  assert.equal(
    productionTimeline({ status: "queued", stage: "generating" })[0].state,
    "waiting",
  );
  const approval = productionTimeline({
    status: "awaiting_audio_approval",
    stage: "previewing",
  });
  assert.deepEqual(
    approval.map((s) => s.state),
    ["done", "done", "waiting", "pending", "pending", "pending", "pending"],
  );
  const render = productionTimeline({ status: "running", stage: "rendering" });
  assert.equal(render[4].state, "active");
  assert.equal(render[5].state, "pending");
  const failed = productionTimeline({ status: "failed", stage: "verifying" });
  assert.equal(failed[5].state, "failed");
  assert.equal(failed[6].state, "pending");
  assert.ok(
    productionTimeline({ status: "completed", stage: "verifying" }).every(
      (s) => s.state === "done",
    ),
  );
  assert.equal(
    productionTimeline({ status: "queued", stage: "speech" })[2].state,
    "done",
  );
  const scriptWait = productionTimeline({
    status: "awaiting_script_approval",
    stage: "script_review",
  });
  assert.equal(scriptWait[0].state, "waiting");
  assert.equal(scriptWait[1].state, "pending");
});
test("unknown stage never marks earlier steps complete", () => {
  assert.ok(
    productionTimeline({ status: "running", stage: "unknown" }).every(
      (s) => s.state !== "done",
    ),
  );
});
test("production preset preserves brand, destination and configured voice", () => {
  const settings = JobRequestSchema.parse({
    generation: { topic: "How Redis Caching Works" },
    brandId: "11111111-1111-4111-8111-111111111111",
    youtubeChannelId: "22222222-2222-4222-8222-222222222222",
    speechOptions: { voiceId: "accepted-voice", modelId: "eleven_v4" },
  });
  const next = applyProductionPreset(settings, "production");
  assert.equal(next.brandId, settings.brandId);
  assert.equal(next.youtubeChannelId, settings.youtubeChannelId);
  assert.deepEqual(next.speechOptions, settings.speechOptions);
  assert.equal(next.generation.targetSeconds, 75);
  assert.equal(next.generation.maxScenes, 8);
  assert.equal(next.storyboardProvider, "openai");
  assert.equal(next.speechProvider, "elevenlabs");
  assert.deepEqual(productionBlockers(next, ready), []);
  assert.equal(
    productionBlockers(next, { ...ready, liveEnabled: false }).length,
    1,
  );
  assert.deepEqual(
    productionBlockers(applyProductionPreset(settings, "mock"), {
      ...ready,
      liveEnabled: false,
    }),
    [],
  );
});
test("production cannot start without required provider configuration", () => {
  const draft = applyProductionPreset(
    JobRequestSchema.parse({ generation: { topic: "Caching" } }),
    "production",
  );
  assert.equal(
    productionBlockers(draft, {
      ...ready,
      openai: { configured: false, model: "" },
      elevenlabs: { configured: false, model: "", voiceId: "" },
    }).length,
    2,
  );
});
