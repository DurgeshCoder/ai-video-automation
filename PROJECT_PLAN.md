# AI Video Studio implementation plan

## Phase 1 — Remotion engine (complete)
- [x] Inspect workspace: empty; Node 24.4.0, npm 11.4.2, FFmpeg and FFprobe installed.
- [x] Consult current official Remotion rendering and metadata documentation; verify npm versions.
- [x] Initialize TypeScript/React/Remotion with pinned dependencies.
- [x] Validate JSON storyboard, implement scene rendering and both aspect ratios.
- [x] Generate Redis caching sample and local mock narration.
- [x] Type check, test validation/timing, render MP4, probe streams and inspect frames.
- [x] Document reproducible commands and verification evidence.

## Milestones and acceptance gates
2. Dynamic animation engine: complete — all eight discriminated scene schemas, layout limits, visual regression coverage and fixtures verified.
3. OpenAI: implementation, offline tests and authorized live API/model smoke test complete; draft quality still needs editorial review. Responses API Structured Outputs, Zod validation, storyboard + SEO, review metadata, mocks, bounded retries and local generation jobs are implemented.
4. ElevenLabs: Hinglish voice selection, timestamped speech adapter, mock adapter, credential-safe logging and transient failure tests.
5. Synchronization: character-to-word alignment, audio-derived frame allocation, silence/padding rules and drift tests.
6. Editing: word captions from true timestamps, transitions, music licensing/assets, envelope-based ducking, branding and visual/audio review.
7. Orchestration: Express, Redis/BullMQ, PostgreSQL migrations, idempotent jobs, cancellation/retries, n8n workflow and authenticated API tests.
8. Review: private R2 artifacts, Telegram preview and authenticated single-use approval bound to artifact hash; rejection/regeneration tests.
9. Publishing: YouTube OAuth, resumable uploads, explicit approval and scheduling/timezone policy, duplicate prevention and private dry-run tests.
10. Deployment: Docker/Compose, secrets, health checks, resource limits, durable storage, backups, metrics and recovery smoke tests.

## Intended architecture
Validated domain contracts → storyboard provider → speech provider → timeline → Remotion renderer → private object store → human approval → publisher.
React only receives validated render data and public local media. Server-side services own secrets. Future worker/API/orchestration modules depend on the domain, not the UI.

## Scope and truthfulness
Phases 1–2 are verified. Live OpenAI generation and six ElevenLabs timestamped speech tracks succeeded. Phases 4–5 now have working adapters/alignment; final media evidence is recorded below. Phase 6 music/ducking and phases 7–10 remain pending. No public publishing is implemented or authorized.

## Phase 1 execution evidence — 2026-12-05

- Implemented five scene types: title, text, SVG architecture diagram, highlighted code and outro. Remaining template types stay in Phase 2.
- Pinned Remotion 4.0.548, React 19.2.9, TypeScript 5.9.3 and Zod 4.6.7; package-lock.json generated.
- Type checking, all 7 domain tests and formatting checks passed.
- Generated six measured local speech tracks; natural Hinglish and true alignment remain unverified.
- Rendered both full-length MP4s: 1,575 frames, 52.5 seconds, 30 FPS, H.264/AAC.
- Portrait: 1080×1920; landscape: 1920×1080. Both passed FFprobe assertions and full FFmpeg decoding.
- Inspected six representative frames in each format. Fixed landscape diagram overlap, rerendered and re-inspected successfully.
- Local job records and SHA-256 hashes are in output/. Full evidence and limitations: docs/VERIFICATION.md.
- Phase 1 complete for the local mock-backed engine. Phases 2–10 remain pending. Nothing was uploaded or published.

## Visual revision 2 — 2026-12-05

- Replaced slide-like layouts with kinetic title entrances, animated Redis stack/orbits, floating request cards, moving packets, responsive diagram layout, progressive code highlighting, staggered feature cards and illustrative TTL countdown.
- Added four-word caption groups with active-word emphasis and chapter progress markers; preserved narration and estimated timing.
- Separated visual components into src/video/Visuals.tsx. Fixed heading newline wrapping and floating card collisions found in review.
- TypeScript, 7 domain tests and formatting passed. Both final 52.5-second renders passed FFprobe and full FFmpeg decoding; all six representative frames per format inspected.
- Original exports: output/v1/. Revised exports: output/redis-short-v2.mp4 and output/redis-landscape-v2.mp4.
- Production speech, true alignment and music/ducking remain pending; this revision only improves visual presentation.

## Configurable presentation milestone — 2026-12-05

- Added strict, defaulted presentation schemas and config/video.json plus an alternate brand/theme in config/minimal.json.
- Branding/logo, typography, palette, visibility, captions, background, transitions and eight variants across the five implemented scene types are now JSON-selectable. Bottom progress defaults to off.
- Removed topic-specific strings and node-ID conditionals from visual components. Hero cards/symbols, node icons/subtitles, packet labels, code filenames, highlights and optional timers are storyboard content.
- Added typed template registries and per-scene overrides. Arbitrary new component behavior and the three remaining scene types still require development.
- CLI accepts prepared input/config/output paths; configure builds Studio props. Render saves resolved props and hashes. Existing audio can be reused for unchanged narration; new speech filenames include a content hash.
- Verified 16 tests, TypeScript and formatting. Rendered and decoded all four combinations of default/alternate theme and portrait/landscape (52.5 seconds, 30 FPS). Inspected six scene frames for each output, including absent bottom indicators, custom logo and row diagrams.
- Customization instructions: docs/CUSTOMIZATION.md. Alternate visual branding intentionally reuses original spoken narration; edit script and regenerate speech when the spoken brand must change.

## Phase 2 execution evidence — 2026-12-05

- Completed quiz, comparison and features/benefits schemas, template registries and configurable variants. All eight requested scene types are now implemented.
- Quiz uses measured question audio, a 15-frame pause, real countdown, answer reveal/hold and trailing padding. Answer text is withheld until reveal. Answer narration is not implemented; thinking/reveal is intentionally silent.
- Added semantic validation for answer index, duplicate quiz options, distinct comparison columns, content lengths and bounded item counts. New templates measure layout and reject shrinking below 80%.
- samples/showcase.json covers all eight templates across nine scenes. Full portrait/default and landscape/alternate renders contain 2,783 frames at 30 FPS (92.779-second container duration), with H.264/AAC. Both passed full decode and metadata checks.
- Inspected nine scenes plus quiz countdown/reveal. Visual regression checks re-rendered and matched all 11 pixel snapshots in each format (22 total); baselines are in tests/visual-baselines/.
- 24 unit/integration tests, TypeScript and formatting passed. Instructions and limitations: docs/TEMPLATES.md.
- Next milestone: Phase 3 — OpenAI Responses API storyboard and SEO generation with Structured Outputs, mock provider, validation, retries and generation tracking. No public publishing or paid provider calls occurred.

## Phase 3 implementation and offline evidence — 2026-12-05

- Installed official openai SDK 7.71.0 after checking current official documentation and Node/Zod compatibility.
- Added Responses API strict required/nullable wire schemas for all eight templates, followed by renderer-domain semantic validation. Handles refusal, incomplete/empty/malformed responses and request mismatches. Uses store:false; SDK retries disabled.
- Added generation CLI, versioned prompt, explicit mock/openai providers, bounded backoff, sanitized errors and unique local jobs. Saves storyboard.json, seo.json, video-config.json, review.json, hashes and attempt state.
- Mock mode supports curated Redis caching/HTTP examples and rejects unsupported topics. Live model/key are required explicitly; no automatic live call, model selection or provider fallback.
- 41 tests, TypeScript and formatting passed. SDK transport tests use fake fetch and never call the live API.
- End-to-end mock job e1093ba2-39d8-4b79-97ed-1786bdb9e2f4 generated HTTP content/SEO, then local speech and output/generated-http-short.mp4. Verified 1080×1920, 30 FPS, 927 frames, H.264/AAC, 30.912-second container duration and full decode. Inspected all four scene frames.
- Target length was 45 seconds; word-count estimate was 34 seconds and actual video 30.9 seconds. Target length remains advisory, not an exact-duration guarantee.
- AGENTS.md now includes module map, commands, handoff status, integration boundaries and pending gates. Detailed generation guide: docs/GENERATION.md.
- [x] Authorized live OpenAI smoke test passed in the subsequent live-provider milestone; schema accepted and usage recorded. Generic draft required editorial improvement; invoice costs were not queried.
- [ ] Human factual/SEO review of generated drafts; no publishing approval exists.
- Next work: resolve the live OpenAI gate when credentials/authorization are available; Phase 4 implementation is ElevenLabs timestamped speech with retained mock support.

## Live providers — 2026-12-05

- OpenAI job 63c9dbc6-c652-4d39-9ce8-e68097323988 succeeded with strict Structured Outputs. The first draft was too generic; original and editorially improved storyboards are preserved separately.
- Six ElevenLabs tracks succeeded using the configured voice and multilingual v2 default; 174 words have actual timestamps. Response cache supports resuming completed scenes.
- Added aligned track validation, pause-aware caption highlighting, provider-aware render job metadata and a mock-compatible CLI.
- Type checking and 45 tests passed before rendering; final media checks are in docs/VERIFICATION.md. No music, cloud upload or publication occurred.

- Live portrait render completed: 2,061 frames / 68.715 seconds, 1080×1920 at 30 FPS; FFprobe/full decode and six scene previews passed. Audio peak -3.5 dBFS. Listening review remains with the user.


## Pronunciation review — 2026-12-05

User reported poor pronunciation in the first live Redis video. Romanized Hindi is a suspected contributor, not a confirmed sole cause. Generated a same-voice mixed Devanagari/English comparison sample from `samples/redis-pronunciation-preview.json`; audio is `output/redis-pronunciation-preview.wav`. Hindi words use native script, TTL is spelled as Hindi letter names, and Durgesh is दुर्गेश. Live TTS and timestamp validation succeeded; voice metadata lookup returned HTTP 401 (cause not established). Await listening feedback before regenerating the entire video or changing global generation/caption policy. Original video remains unchanged; do not claim pronunciation fixed based on decoding alone.


## Requested steps 1–3: Docker-first milestone — 2026-12-05

- [x] Corrected six-scene Redis narration with approved eleven_v4 and Devanagari Hindi; render and probe/decode verified (73.515 s). Hindi caption glyphs visually checked.
- [x] Bounded final-word alignment fix, tested; configurable speech settings and first-scene preview CLI. Prompt v2 requests native Hindi script; AI-language quality still needs content review.
- [x] Express bearer-auth API with strict validation, idempotent submission, preview hash approval, safe artifact downloads and bounded explicit retry.
- [x] BullMQ worker and Prisma/PostgreSQL job persistence with dispatch reconciliation and stage checkpoints.
- [x] Docker image/Compose: API, worker, Redis, PostgreSQL, migrations, CLI tools, persistent media and database storage. No host services used.
- [x] Container verification: TypeScript, 49 tests, 13 full API workflow checks, 6 Postman assertions, failure/retry limit and Redis-outage recovery. npm audit: zero vulnerabilities. Evidence: docs/VERIFICATION.md and output/checks/.
- Step 4 is deliberately deferred: no cloud storage, Telegram, YouTube publishing or n8n deployment. Music/ducking also remains pending.

## Admin dashboard — 2026-12-05

- [x] React/Vite/Tailwind workspace served in Docker: overview, video library, branding, templates, provider configuration and automations.
- [x] PostgreSQL defaults/schedules; strict authenticated APIs; per-job provider settings; transactional topic rotation.
- [x] Audio preview, explicit render approval, retry and protected media downloads.
- [x] Build, TypeScript, 53 unit tests, 10 admin API checks, 13 mock preview-to-MP4 workflow checks, 12 Postman assertions and formatting passed.
- [x] Browser sign-in, overview, brand save and automation editor checked.
- [ ] User-supplied music and audio ducking; public integrations remain deferred.

## Multi-brand dashboard — 2026-12-05

- [x] Official shadcn components, shared accessible dialogs/buttons, profile cards, tabs and brand/channel selectors.
- [x] Persist multiple brand configs and manually saved YouTube destinations; edit/archive/restore.
- [x] Video + automation creation select brand and destination; server resolution, immutable snapshots and replay compatibility.
- [x] Docker migration/build; 56 tests, 9 profile integration checks, 16 Postman assertions, typecheck/format and browser flow review.
- [ ] YouTube OAuth/ownership verification and explicit publishing approval remain a separate milestone.

- [x] User-requested modern neutral dashboard refresh: light sidebar, charcoal hero, blue actions, larger labels and refined cards. Built and visually reviewed in Docker; no video branding changes.

- [x] Brand logo upload/preview/remove + reset/undo colors + hex fields + discard. Shared volume, image validation, 59 tests, eight upload checks, 18 Postman assertions and both-format frame verification complete.
- [x] Improved Redis Short with concrete hook, cache-aside sequence, viewer quiz and takeaway: 2281 frames / 76.033 sec timeline, 76.053 sec MP4. Real ElevenLabs narration/timestamps; full decode and representative scene/quiz frames verified. Prompt v3 guidance, reproducible JSON/config and quality guide added. No music/publication; audience outcomes and listening acceptance remain unmeasured.


## Routed dashboard redesign — 2026-12-05
- [x] React Router pages, Zustand shared state/session cleanup, modular layout/pages, shadcn cards/tabs/dialogs/buttons.
- [x] New overview, approval queue, library grid/list, grouped navigation, login and responsive layout.
- [x] Docker build/typecheck, 61 tests, desktop/mobile browser review and bookmark/reload checks.
- [ ] Video deletion and object storage deferred while UI takes priority. MinIO community upstream is archived; choose supported S3-compatible storage before integration.

## Theme and persistent session — 2026-12-05
- [x] Dark/light themes, remembered preference and dark controls/dialogs.
- [x] Zustand persist operator token in sessionStorage; reload validation, 401/logout cleanup, transient-error retry.
- [x] BrowserRouter clean paths with Express allowlisted page fallback and old hash bookmark migration.
- [x] 63 tests/typecheck/build; 20 Postman assertions; browser refresh, theme retention and logout verified.

## Production creation experience — 2026-12-05
- [x] Production/test choices, live readiness guards, validated inputs and selected brand/channel summary.
- [x] Animated real-phase timeline, approval/failure/complete states and responsive vertical view.
- [x] 67 tests, typecheck/format, 20 Postman assertions and mock brand/channel → approval → verified MP4 workflow.
- [ ] Evaluate further live generated videos for editorial quality; saved channel destinations do not implement public publishing.

### Video deletion — complete (2026-12-05)
- [x] Confirmation controls in library grid/list and video details.
- [x] Authenticated deletion, active-job protection, revision fencing, scoped cleanup and retryable deleting state.
- [x] Deleted jobs excluded from list/counts/media; retained idempotency tombstone prevents accidental regeneration.
- [x] Docker typecheck/build, 69 tests, 9 API checks and 22 Postman assertions; browser confirmed Cancel preserves project.
- Shared audio/cache and branding retained; no cloud storage or YouTube deletion implemented.

## Storage, accounts, YouTube and music — local implementation verified
User explicitly expanded scope on 2026-12-05.
- [x] MinIO Compose service, private S3 storage adapter, generated/media uploads and deletion integration.
- [x] Encrypted provider-account management and per-job/automation selection; no silent account failover.
- [x] Music upload, library selection, verified ducked mixing.
- [x] YouTube OAuth channel connection, editable OpenAI SEO, artifact-bound publishing approval, durable resumable upload tracking.
- [x] Docker tests, local provider simulations, real mock render with music, UI verification and deployment without interrupting active jobs.
- Live OAuth/publishing requires user's Google client and channel consent. Public upload will not be performed as an implementation test.

### Storage/accounts/publishing/music — implemented locally, live Google gate pending
- [x] Private MinIO Compose deployment and AWS S3 SDK adapter; object uploads, authenticated ranges, backfill and deletion integration.
- [x] Encrypted multi-account credentials and selection in video/automation forms.
- [x] Validated music upload, attribution, selection, looped mixing and measured sidechain ducking.
- [x] Google OAuth implementation, channel discovery, protected tokens; editable/re-generated SEO and artifact-bound publishing approval.
- [x] Dedicated resumable publisher, offset-based recovery, duplicate prevention and explicit uncertain states.
- [x] 75 tests, 7 API integration groups, 30 Postman assertions, mock music video and browser review.
- [ ] User Google OAuth client configuration, live channel consent and authorized private upload verification.
- [ ] Production TLS, scoped MinIO credentials, backup/recovery exercise and Google project audit as applicable.
# Visual direction experiment — 2026-12-05

- [x] User switched from Claude to ChatGPT/Codex for the first visual prototype; no additional provider key or paid request used.
- [x] Corrected LangChain/LangGraph explanation based on official references; preserved the old video despite factual errors in its storyboard.
- [x] Separate JSON-driven graph animation study: 20-second portrait MP4, landscape review frames, deterministic explicit steps and schema validation.
- [x] Docker typecheck and 77 tests passed; H.264 1080×1920/30 FPS, 20.000 seconds, full decode passed. Representative portrait/landscape frames reviewed.
- [ ] User style feedback, corrected narration/timestamp alignment and production template integration. This prototype is not an automatic per-topic AI animation service.

### Visual motion refinement
- User accepted the visual direction and requested more noticeable animation.
- Added first-use node reveals, spring entrances, clear arrowheads, packet trails, pulsing active nodes, subtle graph focus and fade/slide transitions in the isolated preview.
- Original preview retained. Current output directory: `output/visual-study-motion-v2/`. Narration alignment and production integration remain pending.
- Verified: Docker typecheck/77 tests, final 20-second MP4/full decode and representative portrait/landscape frames; checkpoint label overlap corrected and rerendered.

## Production diagram motion — 2026-12-05

- [x] Integrate accepted focus style into production diagram registry for both existing layouts, with theme support and classic opt-out.
- [x] Validate ordered narration cues, map real aligned word timestamps, label estimated fallback and persist motion audit JSON.
- [x] Prompt v4 and required-nullable OpenAI wire cues; preserve old domain inputs, old idempotency replay when default omitted, and existing MP4s.
- [x] Docker typecheck/83 tests/format; real cached ElevenLabs audio reused for separate portrait/landscape renders (515 frames, 17.173s container, full decode passed).
- [ ] Verify newly generated live OpenAI drafts comply with cue/visual guidance; no new paid request made.
- This milestone upgrades diagram scenes. The other seven template types retain existing rendering; automatic factual verification is not implemented.

## Reusable infographic layouts — 2026-12-05

- [x] Pipeline stages/packets, Spotlight comparison emphasis and quiz countdown ring; deterministic animation using existing narration cues.
- [x] Additive schemas, generation prompt v6, template defaults and storyboard editor selectors; old inputs retain defaults.
- [x] Timing audit files and cue-frame review; 94 tests/typecheck, mock API round-trip/invalid-cue/approval checks, 33 Postman assertions.
- [x] Deploy API/worker and verify template options in browser.
- [x] Full enhanced Redis Short (72.853s), alternate-brand landscape demo (15.936s) and branded ChatGPT excerpt (8.981s), cached narration only; all H.264/AAC at 30 FPS, full decode and representative frame review passed.
- [ ] Live OpenAI visual-choice quality on arbitrary topics remains unverified; current demos are editorial layouts with reused aligned narration.

## Render failure recovery — 2026-12-05

- [x] Diagnose stale prebuilt public assets (uploaded brand logo exists in mounted public directory but returns 404 from cached bundle).
- [x] Refresh runtime media on bundle cache hits and regression-test late uploads/audio.
- [x] Reuse identity-validated prepared audio on render retries; operator preflight verified all seven cached tracks and approved preview.
- [x] Docker typecheck/90 tests; separate 1080×1920, 30 FPS, 64.149-second H.264/AAC render and full decode passed.
- [x] Original ChatGPT job recovered to completed through normal worker verification/storage; authenticated MP4 range download passed and output hash matches independently verified render.

