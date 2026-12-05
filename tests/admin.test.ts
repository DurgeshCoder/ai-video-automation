import test from "node:test";
import assert from "node:assert/strict";
import {
  AutomationSchema,
  ListQuery,
  SettingsSchema,
} from "../src/server/admin/contracts";
import { SpeechOptionsSchema } from "../src/domain/provider-settings";
const request = { generation: { topic: "How HTTP Works" } };
test("automations default paused and validate frequency/topics", () => {
  const a = AutomationSchema.parse({
    name: "Learning",
    topics: ["How HTTP Works"],
    intervalMinutes: 1440,
    request,
  });
  assert.equal(a.enabled, false);
  assert.equal(a.request.speechProvider, "mock");
  assert.equal(
    AutomationSchema.safeParse({ ...a, intervalMinutes: 1 }).success,
    false,
  );
  assert.equal(AutomationSchema.safeParse({ ...a, topics: [] }).success, false);
});
test("settings never accept API keys or arbitrary provider options", () => {
  assert.equal(
    SettingsSchema.safeParse({ ...request, apiKey: "secret" }).success,
    false,
  );
  assert.equal(
    SpeechOptionsSchema.safeParse({ modelId: "../../bin/sh" }).success,
    false,
  );
  assert.equal(SpeechOptionsSchema.safeParse({ style: 2 }).success, false);
  assert.equal(
    SpeechOptionsSchema.safeParse({ stability: 0, modelId: "eleven_v4" })
      .success,
    true,
  );
});
test("listing pagination rejects unbounded and unknown filters", () => {
  assert.equal(ListQuery.safeParse({ limit: 10000 }).success, false);
  assert.equal(ListQuery.safeParse({ status: "published" }).success, false);
  assert.equal(ListQuery.parse({}).limit, 50);
});
