import test from "node:test";
import assert from "node:assert/strict";
import { BrandSchema, ChannelSchema } from "../src/domain/brands";
import { JobRequestSchema } from "../src/server/contracts";
test("brand config remains strict and archive defaults false", () => {
  assert.equal(
    BrandSchema.parse({ name: "Education", config: {} }).archived,
    false,
  );
  assert.equal(BrandSchema.safeParse({ name: " ", config: {} }).success, false);
  assert.equal(
    BrandSchema.safeParse({ name: "Education", config: { unknown: true } })
      .success,
    false,
  );
});
test("destinations accept channel identifiers but no OAuth secrets", () => {
  assert.equal(
    ChannelSchema.parse({ name: "Learn", identifier: "@learn-code" }).archived,
    false,
  );
  for (const identifier of [
    "https://evil.example",
    "@a",
    "UC123",
    "javascript:alert(1)",
  ])
    assert.equal(
      ChannelSchema.safeParse({ name: "Learn", identifier }).success,
      false,
    );
  assert.equal(
    ChannelSchema.safeParse({
      name: "Learn",
      identifier: "@learn",
      accessToken: "secret",
    }).success,
    false,
  );
});
test("legacy jobs stay compatible and brand selectors require UUIDs", () => {
  assert.equal(
    JobRequestSchema.parse({ generation: { topic: "How Redis Caching Works" } })
      .brandId,
    undefined,
  );
  assert.equal(
    JobRequestSchema.safeParse({
      generation: { topic: "How Redis Caching Works" },
      brandId: "bad",
    }).success,
    false,
  );
});
