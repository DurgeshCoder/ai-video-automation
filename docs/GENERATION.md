# Storyboard and SEO generation

The generation service produces a validated storyboard, SEO metadata and review instructions. It does not publish, create voiceover or silently approve content. The official OpenAI adapter uses Responses API Structured Outputs; the default provider is a local mock.

## Credential-free demo

```sh
npm run generate -- --topic "How HTTP Works" --provider mock --target-seconds 45
npm run generate -- --topic "How Redis Caching Works" --provider mock --target-seconds 60
```

Mock mode uses curated fixtures for Redis caching and HTTP basics. It does not call a language model, does not incorporate source notes, and rejects unsupported topics. Accepted aliases: `redis caching`, `redis cache`, `how redis caching works`, `http`, `http basics`, `how http works` (case-insensitive). It can update the channel name and reduce the fixture to `maxScenes`, but target duration is advisory.

Each run prints a unique directory under `output/generations/<job-id>/`:

- `storyboard.json`: validated renderer input, ready for speech preparation.
- `seo.json`: title, description and tags.
- `video-config.json`: topic-neutral presentation defaults with the requested channel name. This avoids inheriting Redis-specific labels from the sample config.
- `review.json`: mandatory review status, estimated duration and notes; `publishApproved` is always false.
- `job.json`: provider/model, attempts, final state, prompt version, usage if available, artifact hashes and sanitized failure code.

A failed job must not be treated as a valid draft. A new invocation creates a new job; resume/idempotency across generation commands is future orchestration work. Requests, including source notes, are stored locally in the job record; do not supply secrets as reference material.

## Live OpenAI mode

Copy `.env.example` to `.env` and set:

```dotenv
PROVIDER_MODE=mock
OPENAI_API_KEY=your-server-side-key
OPENAI_MODEL=your-account-supported-model-id
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_OUTPUT_TOKENS=7000
GENERATION_MAX_ATTEMPTS=3
```

Choose a model that supports Responses API and strict Structured Outputs. No model is silently selected or switched, and no availability or pricing is assumed. The pinned SDK is `openai@7.71.0`, compatible with the project's Node 22+ and Zod 4 stack.

Explicitly selecting live mode makes a billable API request:

```sh
npm run generate -- --topic "How HTTP Works" --provider openai --format short --target-seconds 60 --max-scenes 6
```

The CLI loads `.env` using Node's built-in loader. Existing exported environment values take precedence. Keep provider mode `mock` by default; setting `PROVIDER_MODE=openai` also enables live calls when no CLI override is supplied. Missing key/model fails clearly—there is no fallback to mock after an API failure.

Optional flags: `--channel`, `--format short|landscape`, `--target-seconds`, `--max-scenes`, `--notes-file path/to/reference.txt`, and `--output directory`. Short target duration is limited to 180 seconds; actual duration is only known after speech preparation. Source notes are reference text, not automatic browsing or fact verification.

## Review and render a generated draft

Replace the placeholder directory with the actual job directory printed by `generate`:

```sh
npm run prepare:sample -- --input output/generations/JOB_ID/storyboard.json --output public/generated.prepared.json --config output/generations/JOB_ID/video-config.json
npm run render:sample -- short --input public/generated.prepared.json --config output/generations/JOB_ID/video-config.json --output output/generated-short.mp4
npm run verify -- short --output output/generated-short.mp4
```

Review the script, technical claims, code examples, quiz answers, captions and SEO. Schema validation proves structure, not accuracy. `review.json` records that work is still required; there is no enforced local-render approval workflow yet. Public publication remains unimplemented and unauthorized.

## Architecture and failure behavior

- `contracts.ts`: request and normalized output schemas, semantic validation, provider interface and estimated duration.
- `wire-schema.ts`: strict API-compatible shape for all eight templates; every property required, optional content nullable. No arbitrary assets or generated executable code.
- `openai-provider.ts`: Responses request with `store: false`, strict JSON schema, refusal/status/JSON checks and sanitized errors.
- `mock-provider.ts`: transparent, deterministic curated fixtures.
- `service.ts`: local job lifecycle, bounded retries, artifact writing and hashes.
- `prompt.ts`: versioned generation instructions, independent of the video UI.

After wire validation, renderer domain checks still enforce node references, quiz answers, code dimensions and layout limits. Branding and source-of-truth topic are checked against the request. The service never marks output approved based on model text.

SDK retries are disabled to avoid multiplying attempts. The service retries connection/timeouts and HTTP 408/409/429/5xx up to the configured limit (default 3, max 5), with exponential backoff/jitter and a 30-second delay cap. Numeric Retry-After is honored within the cap. Authentication, quota exhaustion, refusal, incomplete output, invalid JSON, semantic failure and invalid configuration are not automatically retried. If an incomplete result needs more output tokens, revise the explicit configuration; no hidden extra spend occurs.

## Verification status

The official SDK was tested with an injected fake HTTP transport: request serialization, strict required properties, response parsing, refusal, incompleteness, empty/invalid output, rate limit/quota/authentication errors and connection failures. Service tests cover retries, exhaustion, review-required artifacts, sanitized logs and validation failures.

**No live OpenAI call has been executed.** Server acceptance of the selected model/schema, real output quality and token usage remain unverified until an authorized live smoke test. Mock end-to-end rendering is separate evidence and must never be reported as live AI verification.

Official documentation consulted:

- [Developer quickstart](https://developers.openai.com/api/docs/quickstart)
- [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Official Node SDK and retry configuration](https://github.com/openai/openai-node)
