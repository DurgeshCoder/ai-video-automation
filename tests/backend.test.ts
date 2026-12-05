import test from "node:test";
import assert from "node:assert/strict";
import {
  JobRequestSchema,
  stableJson,
  ApprovalSchema,
  IdempotencyKey,
} from "../src/server/contracts";
test("API defaults to mocks and rejects execution paths and publishing", () => {
  const request = JobRequestSchema.parse({
    generation: { topic: "Redis caching" },
  });
  assert.equal(request.speechProvider, "mock");
  assert.equal(request.storyboardProvider, "mock");
  assert.equal(
    JobRequestSchema.safeParse({ ...request, output: "/etc/passwd" }).success,
    false,
  );
  assert.equal(
    JobRequestSchema.safeParse({ ...request, publishApproved: true }).success,
    false,
  );
});
test("canonical request hashing ignores JSON property order", () => {
  assert.equal(
    stableJson({ b: 1, a: { z: 2, x: 3 } }),
    stableJson({ a: { x: 3, z: 2 }, b: 1 }),
  );
});
test("approval and idempotency require constrained values", () => {
  assert.equal(
    ApprovalSchema.safeParse({ previewSha256: "old" }).success,
    false,
  );
  assert.equal(IdempotencyKey.safeParse("../secret").success, false);
  assert.equal(IdempotencyKey.safeParse("unique-request-123").success, true);
});
