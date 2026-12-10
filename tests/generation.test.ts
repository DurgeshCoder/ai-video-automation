import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  GenerationRequestSchema,
  GenerationError,
  DraftSchema,
  validateDraft,
  type StoryboardProvider,
} from "../src/generation/contracts";
import { MockStoryboardProvider } from "../src/generation/mock-provider";
import { OpenAIStoryboardProvider } from "../src/generation/openai-provider";
import { WireDraftSchema, fromWire } from "../src/generation/wire-schema";
import { runGeneration } from "../src/generation/service";
const request = GenerationRequestSchema.parse({
  topic: "How Redis Caching Works",
});
async function fixture() {
  const result = await new MockStoryboardProvider().generate(request);
  const draft = DraftSchema.parse(result.draft);
  return WireDraftSchema.parse({
    ...draft,
    storyboard: {
      ...draft.storyboard,
      scenes: draft.storyboard.scenes.map((scene) => ({
        ...scene,
        sectionLabel: scene.sectionLabel ?? "",
        captionWords: scene.captionWords ?? null,
        ...(["text", "comparison"].includes(scene.type)
          ? { variant: scene.variant ?? null }
          : {}),
        ...(scene.type === "comparison"
          ? { rowCues: scene.rowCues ?? null }
          : {}),
        ...(scene.type === "title" || scene.type === "outro"
          ? { hero: scene.hero ?? null }
          : {}),
        ...(scene.type === "text"
          ? { timer: scene.timer ?? null, pointCues: scene.pointCues ?? null }
          : {}),
        ...(scene.type === "code" ? { lineCues: scene.lineCues ?? null } : {}),
        ...(scene.type === "features"
          ? {
              items: scene.items.map((item) => ({
                ...item,
                cue: item.cue ?? null,
              })),
            }
          : {}),
        ...(scene.type === "diagram"
          ? {
              edges: scene.edges.map((edge) => ({
                ...edge,
                cue: edge.cue ?? null,
              })),
            }
          : {}),
      })),
    },
  });
}
function response(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}
async function success() {
  return {
    id: "resp_test",
    object: "response",
    status: "completed",
    model: "test-model",
    output: [
      {
        type: "message",
        id: "msg_test",
        status: "completed",
        role: "assistant",
        content: [
          {
            type: "output_text",
            text: JSON.stringify(await fixture()),
            annotations: [],
          },
        ],
      },
    ],
    usage: { input_tokens: 100, output_tokens: 200, total_tokens: 300 },
  };
}
function provider(fetcher: typeof fetch) {
  return new OpenAIStoryboardProvider({
    apiKey: "test-key-not-a-real-secret",
    model: "test-model",
    fetch: fetcher,
  });
}
async function withDirectory(fn: (rootDir: string) => Promise<void>) {
  const rootDir = await mkdtemp(path.join(tmpdir(), "studio-generation-"));
  try {
    await fn(rootDir);
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
}
test("official SDK sends Responses API strict schema and does not store response", async () => {
  let body: any;
  let url = "";
  const ai = provider(async (input, init) => {
    url = String(input);
    body = JSON.parse(String(init?.body));
    return response(await success());
  });
  const result = await ai.generate(request);
  assert(url.endsWith("/responses"));
  assert.equal(body.model, "test-model");
  assert.equal(body.store, false);
  assert.equal(body.text.format.type, "json_schema");
  assert.equal(body.text.format.strict, true);
  assert.deepEqual(JSON.parse(body.input), request);
  assert.equal(result.responseId, "resp_test");
  assert.equal(
    validateDraft(result.draft, request).storyboard.scenes.length,
    6,
  );
  function inspect(schema: any) {
    if (!schema || typeof schema !== "object") return;
    if (schema.type === "object") {
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(
        [...schema.required].sort(),
        Object.keys(schema.properties).sort(),
      );
    }
    for (const value of Object.values(schema))
      if (Array.isArray(value)) value.forEach(inspect);
      else if (value && typeof value === "object") inspect(value);
  }
  inspect(body.text.format.schema);
});
test("refusal never becomes a successful storyboard", async () => {
  const ai = provider(async () =>
    response({
      ...(await success()),
      output: [
        {
          type: "message",
          content: [{ type: "refusal", refusal: "private server text" }],
        },
      ],
    }),
  );
  await assert.rejects(
    ai.generate(request),
    (e: GenerationError) => e.code === "refused" && !e.retryable,
  );
});
test("incomplete and empty Responses outputs fail without content retries", async () => {
  for (const [patch, code] of [
    [{ status: "incomplete" }, "incomplete"],
    [{ output: [] }, "empty_output"],
  ] as const) {
    const ai = provider(async () =>
      response({ ...(await success()), ...patch }),
    );
    await assert.rejects(
      ai.generate(request),
      (e: GenerationError) => e.code === code && !e.retryable,
    );
  }
});
test("malformed model JSON is rejected", async () => {
  const ai = provider(async () => {
    const s = await success();
    s.output[0].content[0].text = "{broken";
    return response(s);
  });
  await assert.rejects(
    ai.generate(request),
    (e: GenerationError) => e.code === "invalid_output",
  );
});
test("wire validity does not bypass semantic diagram checks", async () => {
  const f = await fixture();
  const s = f.storyboard.scenes.find((s) => s.type === "diagram")!;
  if (s.type === "diagram") s.edges[0].to = "missing";
  assert.throws(
    () => validateDraft(fromWire(f), request),
    (e: GenerationError) => e.code === "invalid_content",
  );
});
test("429 honors bounded retry-after and hides provider details", async () => {
  const ai = provider(async () =>
    response(
      {
        error: {
          message: "sensitive text should not persist",
          type: "rate_limit",
          code: "rate_limit_exceeded",
        },
      },
      429,
      { "retry-after": "2" },
    ),
  );
  await assert.rejects(
    ai.generate(request),
    (e: GenerationError) =>
      e.retryable &&
      e.retryAfterMs === 2000 &&
      !e.message.includes("sensitive"),
  );
});
test("authentication and insufficient quota are not retried", async () => {
  for (const [status, code] of [
    [401, "invalid_api_key"],
    [429, "insufficient_quota"],
  ] as const) {
    let calls = 0;
    const ai = provider(async () => {
      calls++;
      return response(
        { error: { message: "secret-value", type: "error", code } },
        status,
      );
    });
    await assert.rejects(
      ai.generate(request),
      (e: GenerationError) =>
        !e.retryable && !e.message.includes("secret-value"),
    );
    assert.equal(calls, 1);
  }
});
test("connection errors are retryable without SDK retry multiplication", async () => {
  let calls = 0;
  const ai = provider(async () => {
    calls++;
    throw new TypeError("network includes a secret");
  });
  await assert.rejects(
    ai.generate(request),
    (e: GenerationError) =>
      e.code === "connection" && e.retryable && !e.message.includes("secret"),
  );
  assert.equal(calls, 1);
});
test("live mode requires explicit key and model", () => {
  assert.throws(() => new OpenAIStoryboardProvider({ apiKey: "", model: "x" }));
  assert.throws(
    () => new OpenAIStoryboardProvider({ apiKey: "fake", model: "" }),
  );
});
test("mock mode supports another topic and updates spoken branding", async () => {
  const req = GenerationRequestSchema.parse({
    topic: "How HTTP Works",
    channel: "Dev Lab",
    maxScenes: 3,
  });
  const result = await new MockStoryboardProvider().generate(req);
  const draft = validateDraft(result.draft, req);
  assert.equal(draft.storyboard.scenes.length, 3);
  assert(draft.storyboard.scenes.at(-1)!.narration.includes("Dev Lab"));
  assert(!JSON.stringify(draft).includes("Redis"));
});
test("unsupported mock topic errors rather than hallucinating", async () => {
  await assert.rejects(
    new MockStoryboardProvider().generate({
      ...request,
      topic: "Quantum networking",
    }),
    (e: GenerationError) => e.code === "unsupported_mock_topic",
  );
});
test("service persists review-required artifacts with hashes", () =>
  withDirectory(async (rootDir) => {
    const result = await runGeneration(request, new MockStoryboardProvider(), {
      rootDir,
    });
    const job = JSON.parse(
      await readFile(path.join(result.directory, "job.json"), "utf8"),
    );
    const review = JSON.parse(
      await readFile(path.join(result.directory, "review.json"), "utf8"),
    );
    assert.equal(job.state, "completed");
    assert.equal(job.attempts.length, 1);
    assert.equal(review.status, "required");
    assert.equal(review.publishApproved, false);
    assert.match(job.hashes["storyboard.json"], /^[a-f0-9]{64}$/);
    assert.equal(job.provider, "mock");
  }));
test("service retries transient failures with bounded attempts", () =>
  withDirectory(async (rootDir) => {
    let calls = 0;
    const delays: number[] = [];
    const mock = new MockStoryboardProvider();
    const p: StoryboardProvider = {
      name: "mock",
      async generate(r) {
        calls++;
        if (calls < 3)
          throw new GenerationError("http_503", "Temporary failure", true);
        return mock.generate(r);
      },
    };
    const result = await runGeneration(request, p, {
      rootDir,
      sleep: async (ms) => {
        delays.push(ms);
      },
      random: () => 0,
    });
    assert.equal(calls, 3);
    assert.deepEqual(delays, [500, 1000]);
    const job = JSON.parse(
      await readFile(path.join(result.directory, "job.json"), "utf8"),
    );
    assert.equal(job.attempts[2].state, "completed");
  }));
test("invalid semantic output fails once and writes no storyboard", () =>
  withDirectory(async (rootDir) => {
    let calls = 0;
    const p: StoryboardProvider = {
      name: "mock",
      async generate() {
        calls++;
        return { model: "test", draft: { bad: true } };
      },
    };
    await assert.rejects(runGeneration(request, p, { rootDir }));
    assert.equal(calls, 1);
    const [id] = await readdir(rootDir);
    const files = await readdir(path.join(rootDir, id));
    assert(!files.includes("storyboard.json"));
    const job = JSON.parse(
      await readFile(path.join(rootDir, id, "job.json"), "utf8"),
    );
    assert.equal(job.state, "failed");
  }));
test("unexpected errors are sanitized in job records", () =>
  withDirectory(async (rootDir) => {
    const p: StoryboardProvider = {
      name: "mock",
      async generate() {
        throw new Error("sk-private-secret");
      },
    };
    await assert.rejects(runGeneration(request, p, { rootDir }));
    const [id] = await readdir(rootDir);
    assert(
      !(await readFile(path.join(rootDir, id, "job.json"), "utf8")).includes(
        "sk-private-secret",
      ),
    );
  }));
test("retry exhaustion ends in failed state", () =>
  withDirectory(async (rootDir) => {
    let calls = 0;
    const p: StoryboardProvider = {
      name: "mock",
      async generate() {
        calls++;
        throw new GenerationError("http_500", "Temporary failure", true);
      },
    };
    await assert.rejects(
      runGeneration(request, p, {
        rootDir,
        maxAttempts: 2,
        sleep: async () => {},
      }),
    );
    assert.equal(calls, 2);
    const [id] = await readdir(rootDir);
    assert.equal(
      JSON.parse(await readFile(path.join(rootDir, id, "job.json"), "utf8"))
        .state,
      "failed",
    );
  }));
test("request and output mismatches are rejected", async () => {
  assert.equal(
    GenerationRequestSchema.safeParse({ topic: "x" }).success,
    false,
  );
  assert.equal(
    GenerationRequestSchema.safeParse({
      topic: "HTTP",
      targetSeconds: 300,
      format: "short",
    }).success,
    false,
  );
  const f = fromWire(await fixture());
  assert.throws(() =>
    validateDraft(f, { ...request, channel: "Different brand" }),
  );
});
test("service repairs display-language and missing-visual defects before accepting generated content", () =>
  withDirectory(async (rootDir) => {
    const valid = fromWire(await fixture());
    const bad = structuredClone(valid);
    bad.storyboard.scenes[0].title = "हिंदी title";
    delete bad.storyboard.scenes[0].hero;
    let repairs = 0;
    const p: StoryboardProvider = {
      name: "openai",
      async generate() {
        return { model: "test", draft: bad };
      },
      async repair(_request, _draft, error) {
        repairs++;
        assert.match(error, /English display text/);
        assert.match(error, /hero/);
        return { model: "test", draft: valid };
      },
    };
    const result = await runGeneration(request, p, { rootDir });
    assert.equal(repairs, 1);
    assert.equal(result.reviewRequired, true);
  }));

test("service runs one bounded repair pass when semantic validation fails", () =>
  withDirectory(async (rootDir) => {
    const valid = fromWire(await fixture());
    const bad = structuredClone(valid);
    bad.storyboard.channel = "Wrong channel";
    let repairedWith = "";
    const p: StoryboardProvider = {
      name: "openai",
      async generate() {
        return { model: "test-model", draft: bad };
      },
      async repair(_req, _draft, err) {
        repairedWith = err;
        return { model: "test-model", draft: valid };
      },
    };
    const res = await runGeneration(request, p, { rootDir });
    assert.equal(res.provider, "openai");
    assert.match(repairedWith, /Wrong|Expected topic/);
    const job = JSON.parse(
      await readFile(path.join(res.directory, "job.json"), "utf8"),
    );
    assert.equal(job.state, "completed");
    assert.equal(job.attempts[0].repaired, true);
  }));
