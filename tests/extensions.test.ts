import test from "node:test";
import assert from "node:assert/strict";
import { seal, unseal } from "../src/server/integrations/secrets";
import {
  MetadataSchema,
  approvalHash,
  youtubeMetadata,
} from "../src/server/integrations/publication-contract";
import {
  validSession,
  uploadedOffset,
} from "../src/server/integrations/youtube-client";
import { musicFilter } from "../src/server/integrations/music";
import { JobRequestSchema } from "../src/server/contracts";
const metadata = MetadataSchema.parse({
  title: "Redis caching",
  description: "An accurate explanation",
  tags: ["redis"],
  madeForKids: false,
  containsSyntheticMedia: true,
});
test("encrypted credentials authenticate context and reject tampering", () => {
  const previous = process.env.CREDENTIAL_ENCRYPTION_KEY;
  process.env.CREDENTIAL_ENCRYPTION_KEY = "11".repeat(32);
  try {
    const value = seal("secret-provider-key", "provider:one");
    assert.ok(!value.includes("secret-provider-key"));
    assert.equal(unseal(value, "provider:one"), "secret-provider-key");
    assert.throws(() => unseal(value, "provider:two"));
    const pieces = value.split(".");
    pieces[2] = "AA" + pieces[2].slice(2);
    assert.throws(() => unseal(pieces.join("."), "provider:one"));
  } finally {
    if (previous === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
    else process.env.CREDENTIAL_ENCRYPTION_KEY = previous;
  }
});
test("publication approval binds exact metadata, channel and bytes", () => {
  const h = approvalHash("job", "hash", "channel", metadata);
  assert.notEqual(h, approvalHash("job", "changed", "channel", metadata));
  assert.notEqual(h, approvalHash("job", "hash", "other", metadata));
  assert.notEqual(
    h,
    approvalHash("job", "hash", "channel", { ...metadata, privacy: "public" }),
  );
  assert.equal(youtubeMetadata(metadata).status.privacyStatus, "private");
});
test("scheduled metadata cannot bypass private upload or tag bounds", () => {
  assert.throws(() =>
    MetadataSchema.parse({
      ...metadata,
      privacy: "public",
      publishAt: "2030-01-01T00:00:00Z",
    }),
  );
  assert.throws(() =>
    MetadataSchema.parse({ ...metadata, tags: Array(20).fill("a".repeat(50)) }),
  );
  assert.throws(() => MetadataSchema.parse({ ...metadata, title: "<bad>" }));
});
test("resumable upload only sends credentials to Google upload hosts", () => {
  assert.throws(() =>
    validSession("https://attacker.example/upload/youtube/v3/videos"),
  );
  assert.throws(() =>
    validSession("http://www.googleapis.com/upload/youtube/v3/videos"),
  );
  assert.equal(
    validSession(
      "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=abc",
    ).startsWith("https:"),
    true,
  );
});
test("resumable offset parsing handles new, partial and invalid uploads", () => {
  assert.equal(uploadedOffset(new Response(null, { status: 308 }), 100), 0);
  assert.equal(
    uploadedOffset(
      new Response(null, { status: 308, headers: { range: "bytes=0-49" } }),
      100,
    ),
    50,
  );
  assert.throws(() =>
    uploadedOffset(
      new Response(null, { status: 308, headers: { range: "bytes=0-999" } }),
      100,
    ),
  );
  assert.throws(() => uploadedOffset(new Response(null, { status: 404 }), 100));
});
test("music and provider options are validated without accepting secrets", () => {
  assert.throws(() =>
    JobRequestSchema.parse({
      generation: { topic: "How Redis Works" },
      openaiApiKey: "secret",
    }),
  );
  assert.throws(() =>
    JobRequestSchema.parse({
      generation: { topic: "How Redis Works" },
      music: { assetId: "bad", volume: 4 },
    }),
  );
  assert.match(musicFilter(0.12, true), /sidechaincompress/);
  assert.doesNotMatch(musicFilter(0.12, false), /sidechaincompress/);
  assert.throws(() => musicFilter(4, true));
});
