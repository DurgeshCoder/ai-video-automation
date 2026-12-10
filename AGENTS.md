# AI Video Studio — Agent Instructions

These instructions apply throughout this repository.


## Handoff status (updated 2026-12-05)

- User explicitly requested steps 1–3 only. **Run all application services, CLI generation, rendering, dependency tooling and tests in Docker Compose containers. Do not start Node/Redis/Postgres/FFmpeg services directly on the host.** Host file editing is fine. Docker Desktop is available.
- Implemented: all eight JSON templates, branding, OpenAI structured storyboard generation, ElevenLabs timestamp speech, native-Hindi narration workflow, preview approval, authenticated Express API, BullMQ worker, Prisma/PostgreSQL persistence and Compose deployment setup.
- User accepted the `eleven_v4` mixed Devanagari/English preview. Full corrected Redis video is `output/redis-v4-short.mp4`: 2,205 frames / 73.515 seconds, 1080×1920, 30 FPS; full decode and six scene snapshots reviewed.
- Native-script source is `samples/redis-hindi-reviewed.json`. Original AI draft and later editorial versions remain separate. Prompt v2 requests Devanagari Hindi + English technical terms; no new live OpenAI request was made to prove this prompt's language compliance.
- Dockerfile includes FFmpeg, system Chromium, Noto Hindi fonts and espeak-ng (Linux mock speech). Compose runs postgres, redis, one-shot migrate, api and worker; tools profile runs CLI checks. API is localhost:3000, single-operator bearer authentication. React/Vite/Tailwind dashboard is served at the API root; see docs/DASHBOARD.md.
- API lifecycle: submit topic → first-scene audio preview → hash-bound render approval → full speech → MP4 → verification. This is **not publication approval**. No R2, Telegram, YouTube publisher, n8n host, music/ducking or production rollout was implemented.
- Verified in containers: TypeScript, 56 tests, 9 brand/channel checks and 16 Postman assertions (previous milestone: 10 admin API checks and 13 full workflow checks), bounded retries and Redis-outage recovery; npm audit reports 0 vulnerabilities. See docs/DOCKER.md, docs/API_CONTRACT.md, PROJECT_PLAN.md and docs/VERIFICATION.md for commands and actual verification. Workspace has no Git repository/remote; do not claim a commit.

## Start here when continuing this project

1. Read PROJECT_REQUIREMENTS.md, PROJECT_PLAN.md, then the relevant guide in docs/.
2. Inspect current files and user changes; do not overwrite existing config or regenerate reviewed artifacts unnecessarily.
3. Run `docker compose run --rm tools npm run typecheck` and `docker compose run --rm tools npm test` before substantive changes. Tests must not make live provider calls.
4. Implement only the current milestone, preserve validated contracts, run relevant tests and real rendering when render behavior changes.
5. Update this handoff, PROJECT_PLAN.md, README.md and docs/VERIFICATION.md with actual evidence and pending gates.

## Module map

| Location | Responsibility |
| --- | --- |
| src/domain/storyboard.ts | Eight scene schemas, prepared audio contract, frame timeline and quiz timing |
| src/domain/config.ts | Strict branding/theme/layout/caption/template configuration |
| src/domain/layout.ts, review.ts | Readability bounds and representative render frames |
| src/video/registry.tsx | Type-safe template selection and per-scene variants |
| src/video/Visuals.tsx, LearningTemplates.tsx | Frame-driven React/SVG visuals |
| src/video/Video.tsx, Root.tsx | Composition assembly, captions, branding and aspect ratios |
| src/generation/contracts.ts | Generation request, normalized drafts, provider interface and semantic validation |
| src/generation/wire-schema.ts | Separate OpenAI-compatible required/nullable schema for all eight scene types |
| src/generation/openai-provider.ts | Official SDK Responses API integration; never import into video/browser code |
| src/generation/mock-provider.ts | Curated Redis/HTTP fixtures; does not generate arbitrary topics |
| src/generation/service.ts | Bounded retries, persisted local jobs, review status and artifact hashes |
| src/providers/local-speech.ts | macOS mock speech adapter; elevenlabs.ts adds live timestamped speech |
| scripts/ | CLI generation, speech preparation, configuration, rendering and verification |
| config/video.json, minimal.json | Default and alternate editable presentation settings |
| samples/ | Reproducible Redis, HTTP and all-template showcase content |
| tests/visual-baselines/ | Platform/input-specific pixel baselines; update only after visual review |

## Commands for the next agent

```sh
docker compose up -d --build
docker compose run --rm tools npm run typecheck
docker compose run --rm tools npm test
docker compose run --rm tools npm run test:api
docker compose logs -f api worker
```

Generated draft commands and argument routing are documented in docs/GENERATION.md. Content/presentation customization is in docs/CUSTOMIZATION.md; all eight templates, showcase and visual regression commands are in docs/TEMPLATES.md. `--input` for speech preparation is a storyboard; `--input` for rendering/configure is prepared audio+storyboard data. Verification reads the exact `.props.json` saved alongside the MP4.

## Integration constraints and known limitations

- Generation defaults to mock. Live mode requires explicit `--provider openai` or deliberately configured `PROVIDER_MODE=openai`, plus OPENAI_API_KEY and OPENAI_MODEL. Do not set a model silently or treat credentials as permission for unrelated spend.
- Keep `store: false` and SDK `maxRetries: 0`; service retries own the bounded attempt budget. Do not retry refusal, invalid content, authentication or quota exhaustion automatically. Never print raw provider errors, headers or secrets.
- Wire schema and renderer schema serve different purposes. Strict Structured Outputs requires every wire property to be required, nullable where unused; domain parsing then enforces graph references, quiz correctness bounds and layout limits. Preserve tests for both.
- Generation completion means a validated draft, not factual accuracy or approval. `review.json` remains required and publishApproved false. Use generated video-config.json for a topic-neutral render; sample config/video.json contains Redis demo labels.
- Generated artifacts live under output/ and public/*.prepared.json; audio is under public/audio/. These are ignored by Git. Preserve source fixtures/config and document reproduction commands.
- Target duration is an estimate until speech exists. Quiz narration asks only the question; thinking/reveal are silent and answer explanation is visual only.
- Mock captions are estimated. ElevenLabs captions use validated real word timestamps and leave pauses unhighlighted. No background music/ducking exists yet.
- SpeechProvider/TrackSchema support local-mock estimated and ElevenLabs aligned tracks. Preserve alignment validation and include narration/voice/model/settings/format/version in cache identity. Completed responses live in output/speech-cache, never public/. See docs/SPEECH.md. Timeouts stop because billing is ambiguous; HTTP 429/5xx have bounded retries.
- API jobs have PostgreSQL-backed idempotency and pending dispatch reconciliation to BullMQ. Completed generation and speech artifacts are reused on explicit retry (maximum three attempts). Direct generation CLI invocations still create new job directories. Stalled running work fails for manual retry because remote paid calls may have completed.
- Visual baselines assume stable platform, fonts, Chromium and prepared inputs. Inspect changed frames before updating expected hashes.

## Sources of truth and scope

- Read `PROJECT_REQUIREMENTS.md` before implementing features and `PROJECT_PLAN.md` before selecting the next milestone.
- Follow the user's current scope. A documentation-only request does not authorize starting the next implementation phase.
- Implement and verify phases systematically. Previous conceptual discussions are not proof of working code.
- Update `PROJECT_PLAN.md` with actual execution evidence, remaining work and blockers. Never mark scaffolds or untested integrations as complete.

## Stack and boundaries

- Use Node.js and strict TypeScript; React/Vite/Tailwind for the dashboard, React/Remotion for video, and Express for APIs.
- Use Zod contracts, PostgreSQL/Prisma persistence and Redis/BullMQ jobs when their phases begin.
- Keep API requests and rendering in separate processes. Keep domain contracts independent of React and infrastructure.
- Isolate OpenAI, ElevenLabs, R2, Telegram and YouTube behind provider interfaces. n8n is optional orchestration, not the source of core business rules.
- Consult current official documentation and check compatible dependency versions before adding integrations. Pin packages, retain the lockfile and keep every Remotion package on the same exact version.
- Write working modular code, not pseudocode or placeholder success paths. Avoid installing future-phase dependencies before they are needed.

## Video and content rules

- Default channel: **Learn Code With Durgesh**. Use a professional dark theme with green accents.
- Support 1080×1920 Shorts and 1920×1080 explanations at 30 FPS.
- Drive scenes from validated JSON. Use discriminated schemas for template types, enforce layout limits and validate diagram references and timing.
- Never execute AI-generated code as application code. Display code examples as content.
- Use deterministic frame-driven animation; avoid randomness without a seed, wall-clock timing and runtime external requests during rendering.
- Prepare local media before rendering. Derive final timing from measured audio and validated alignment.
- Keep production Hinglish speech and true word timestamps distinct from local mocks and estimated timing.
- Do not claim universal performance improvements or treat schema validation as factual verification.

## Security and publishing

- Keep secrets in environment variables. Maintain `.env.example`; never commit real keys, tokens or `.env` files.
- Do not expose secrets through logs, frontend bundles, fixtures or rendered assets.
- Validate external input, media paths and callback authenticity. Apply authentication/authorization when API and dashboard phases begin.
- Keep artifacts private by default. Use explicit, authenticated approval tied to artifact hash/version and publication metadata.
- **Never publicly publish or schedule publication without explicit user approval.** A changed artifact invalidates old approval; publishing must be disabled by default.
- Do not initiate paid live-provider work solely to replace an available mock without established authorization for that use.

## Reliability and verification

- Provide explicit mock providers when credentials are unavailable; report which provider actually ran.
- Use bounded retries with backoff only for transient failures. Surface schema/configuration failures clearly.
- Track durable job state and structured, redacted logs with job identifiers. Make retried operations idempotent, especially publishing.
- Test validation, timeline boundaries, error paths and retry behavior as relevant to the current change.
- For engine changes, run type checking and relevant tests, perform a real render, probe the output and inspect representative frames. Review audio when modifying speech/mixing.
- Verify both aspect ratios when changing layout. Do not call a render verified just because a command was prepared.
- Documentation-only changes require content/link review, not media rendering or new tests.

## Documentation and handoff

- Maintain executable setup, development, test and rendering commands in `README.md` as features are implemented.
- Document required tools, environment variables, generated artifact locations and known limitations.
- Report what changed, what actually passed, and what remains unverified. Distinguish mock evidence from live-provider evidence.
- Keep generated media and caches out of version control unless explicitly required; keep reproducible sample inputs in source control.

## Configurable presentation

- Keep brand names, topic labels, hero cards, diagram node icons/subtitles, filenames and timer copy in config/storyboard JSON, never conditional on specific topic IDs in renderer components.
- Put presentation controls in the strict schema in src/domain/config.ts. Preserve explicit false values and reject unknown options.
- Route scene variants through src/video/registry.tsx. New behavior requires schema, registry, documentation and verification; do not imply arbitrary new templates can be generated from JSON alone.
- Verify config changes using both default and alternate branding, and both aspect ratios when layout changes. Preserve resolved render props alongside output artifacts.


## Pronunciation review — 2026-12-05

User reported poor pronunciation in the first live Redis video. Romanized Hindi is a suspected contributor, not a confirmed sole cause. Generated a same-voice mixed Devanagari/English comparison sample from `samples/redis-pronunciation-preview.json`; audio is `output/redis-pronunciation-preview.wav`. Hindi words use native script, TTL is spelled as Hindi letter names, and Durgesh is दुर्गेश. Live TTS and timestamp validation succeeded; voice metadata lookup returned HTTP 401 (cause not established). Await listening feedback before regenerating the entire video or changing global generation/caption policy. Original video remains unchanged; do not claim pronunciation fixed based on decoding alone.


### Configured model comparison — 2026-12-05
User configured ELEVENLABS_MODEL_ID=eleven_v4. Live same-text speech succeeded; decoded WAV lasts 19.28 seconds at output/redis-pronunciation-eleven-v4.wav. Preparation rejected final aligned word ending at 19.36 seconds (80 ms beyond audio; existing tolerance 50 ms). Keep validation intact: no prepared render artifact was accepted. Cached response: output/speech-cache/pronunciation-devanagari-3c5a7e7ee988-3c5a7e7ee988.response.json. Diagnose tail alignment before using this model for the full video; do not rebill this preview unnecessarily. Pronunciation quality awaits listening comparison.

<API_TASKS>
Before responding to any non-trivial API engineering task — designing, implementing, mocking, testing, monitoring, documenting, or deploying an API or Postman Flow — read `postman/skills/api-engineer/SKILL.md` and follow it. It is the default entry point for API work in this repository. Pure questions and trivial one-line edits do not need it.
</API_TASKS>


## Current backend implementation notes

- `src/server/contracts.ts`: strict inputs and canonical idempotency hashing. `app.ts`: auth, HTTP state transitions and constrained artifact downloads. `runtime.ts`: Prisma + explicit ioredis clients (BullMQ v6 requires this) and dispatch reconciliation. `pipeline.ts`: saved checkpoints and worker-stage orchestration; external commands use argument arrays without a shell. `worker.ts`: sequential worker and reconciliation loop.
- Prisma schema/migration are under prisma/. Client is generated inside the image. Never import server/providers into the Remotion browser bundle.
- Source provider errors are sanitized; local generation jobs preserve safe failure codes. Worker child command logs are deliberately not relayed to the API. Inspect generated artifacts for diagnosis.
- Audio approval fingerprint binds provider/voice/model/settings and complete storyboard. Changed settings require a new preview/job. `/approve-audio` only accepts the current preview hash. `publishApproved` always remains false.
- Final-word overruns up to 100 ms may be clipped only if the word starts inside measured audio. All other timing defects still fail. Tests cover this boundary; raw response is preserved.
- Dependency overrides ws 8.23.1 and effect 3.22.1 fix transitive advisories without downgrading Remotion/Prisma. Keep their regression checks when updating dependencies.
- Historical pronunciation notes below describe earlier failures; the user subsequently accepted v4 pronunciation and requested full regeneration. Do not infer new publishing permission from this.

- Worker updates are fenced by job revision + running status, so stale attempts cannot overwrite newer retry state. Unrecoverable local output-directory errors are persisted as failed jobs.

## Dashboard handoff — 2026-12-05

- `dashboard/`: React + Vite 7 + Tailwind 4 UI, bundled in Docker and served by Express. Token stays in tab memory. Never put provider keys into UI storage or responses.
- `src/server/admin/`: validated defaults, integration status, paginated jobs, automation CRUD and transactional interval scheduler. Prisma admin migration stores settings/schedules. `presenter.ts` is shared public job projection.
- Per-job `speechOptions` and `openaiModel` snapshot non-secret settings; provider identity and child process env must use the same resolved values. Never mutate global provider environment for one job.
- Automations default paused, rotate topics, skip missed intervals and always stop for hash-bound audio approval. Global ALLOW_LIVE_PROVIDERS still gates paid jobs. Existing jobs/automations retain configuration snapshots when defaults change.
- UI covers overview, library, create/preview/approve/retry/download, branding, template variants, provider defaults and topic schedules. Keys/deployment settings stay in .env. Music awaits the user's YouTube Audio Library file. R2/Telegram/YouTube/n8n remain deferred; no publication authorization.
- Verification commands: docs/DASHBOARD.md. Tests use mock providers only. Vite output is baked into image: rebuild/recreate services and reload browser after edits. No host dev server.

## Multi-brand / shadcn handoff — 2026-12-05

- Dashboard shared Button/Modal now use official shadcn/Radix source. Profiles.tsx manages reusable brands + manually saved YouTube destinations and shared creation selectors. Keep the vendor license.
- Prisma migration 202612050003_brands adds BrandProfile and YoutubeChannel. src/domain/brands.ts validates identifiers/config; src/server/admin/brands.ts provides authenticated list/create/update/archive and resolves request snapshots.
- POST jobs hashes the original normalized request, then resolves active profile IDs. Idempotent replay uses the original saved job before resolving changed/archived profiles. Never trust client snapshot metadata for a new job.
- Automations preserve same-ID snapshots on edit/pause; choosing different IDs resolves fresh profiles. Scheduler copies saved request. Archiving blocks new selection, not historical runs. No FK is needed for immutable JSON snapshots.
- YouTube channel records are destinations ONLY: no OAuth, verified ownership, tokens or publishing. No YouTube identifier was guessed for the user. Temporary UI destination removed after checks.
- User explicitly enabled ALLOW_LIVE_PROVIDERS=true in local .env in the prior turn. Keep example defaults false. Do not run paid generation as an incidental test.
- Verified Docker build/typecheck/format, 56 unit tests, 9 brand/channel API checks, 16 Postman assertions. Browser verified brand save, channel save, video selectors, automation editor and no console errors. Guide/evidence: docs/DASHBOARD.md, docs/VERIFICATION.md, output/checks/brands.json.

## Dashboard appearance — latest user preference

User rejected the green dashboard theme. Use neutral white/slate surfaces, graphite text and subtle blue actions. Sidebar is light; overview hero is charcoal. Dashboard styling lives in dashboard/src/style.css; video brand colors remain user-controlled and were not changed by this UI refresh. Docker build/typecheck/format passed; browser screenshot reviewed with no captured console errors.

## Brand editor uploads — 2026-12-05

- Authenticated raw POST /v1/assets/logo accepts static PNG/JPEG/WebP <=5 MiB/16M pixels. Sharp normalizes to PNG <=1024px, preserves alpha, strips metadata. Hash asset names, authenticated previews, no arbitrary paths.
- Shared uploads_data volume at public/uploads persists across API/worker/tools. Preserve it with database/output backups. Removing a logo changes its config reference, not historical files.
- BrandAssets.tsx provides upload/replace/remove, authenticated blob previews, all 12 hex colors, reset/undo, and discard draft. Save required. Reset restores renderer defaults, independent of neutral dashboard colors.
- Verified 59 tests, 8 local upload API checks, 18 Postman assertions and rendered logo frames in both formats. Browser upload/preview/reset/undo/discard checked; test logo was not saved over the user's brand.

## Current video quality iteration

- User requested a more engaging 60–90 sec Redis Short. Editorial script: samples/redis-engagement-reviewed.json; independent blue-accent render config: config/redis-engagement.json. Keep prior accepted video and workspace brand settings unchanged.
- Eight scenes: concrete repeated-read hook, miss, fill, hit, 3-sec quiz + 3-sec reveal, code, freshness caveat, recap/use-case question. Measured ElevenLabs timeline: 2281 frames / 76.033 sec.
- Prompt v3 adds pedagogical guidance for future generated drafts; this editorial sample does not prove autonomous AI compliance. No audience-retention or revenue claims are measured. Source references/commands in docs/VIDEO_QUALITY.md.
- Live narration completed with configured voice/model; cached responses retained. Final artifact: output/redis-engagement-short.mp4 (1080×1920, 30 FPS, H.264/AAC; container 76.053 sec). Full decode passed; eight scenes plus quiz countdown/reveal visually reviewed. Hook/outro reduced to two floating cards to avoid subtitle overlap; audio reused without new calls. 59 tests/typecheck/format passed. Listening acceptance remains with user; no music or publishing. Never regenerate paid tracks unnecessarily.


## Routed dashboard redesign — 2026-12-05

- User prioritized UI redesign over the preceding delete-video/storage request. No delete endpoint or MinIO integration was implemented; keep those requests pending.
- React/Vite + existing shadcn/Radix components retained. React Router DOM 7.18.7 uses HashRouter (`/#/videos`, `/#/profiles`, etc.) to support bookmarks/reloads on the existing static Express host without changing API routes. Next.js is not used.
- App.tsx defines routes; layout/StudioLayout.tsx owns the shell/polling/dialogs; pages/ owns overview/library/login; store/studio.ts uses Zustand 5.1.0 for session/workspace data, filters, view, notifications and shared dialogs. Form drafts remain component-local. No credentials or workspace state are persisted in localStorage.
- Session/request epochs reject stale refresh results after sign-out or newer filters. Store tests cover both races. All 61 tests and typecheck passed; Docker build deployed. Browser reviewed desktop/mobile, library grid/list/filter, brands/templates/automations, create dialog, and reload returning to the requested route after sign-in; no console errors captured.
- Design: neutral surfaces, muted blue accents, compact grouped sidebar, project cards and approval queue. Card covers are illustrative topic cards, not rendered thumbnails. Search applies to the current page (50 jobs).
- User accepted the 76-second Redis Short as quality reference and explicitly confirmed publication requires separate approval. No public publishing permission exists.


## Dark theme, routing and remembered login — latest instructions

- User explicitly requested storing login so refresh stays authenticated. This supersedes earlier memory-only session instructions: Zustand `persist` saves only the operator API token in sessionStorage (`studio-session`). Never store provider keys. Logout and API 401 clear the stored token; requests are revalidated on reload. Temporary restore outages retain the token and offer retry. Tab storage is same-origin JavaScript-readable, not an HttpOnly session; browser restart persistence is not promised.
- `store/preferences.ts` contains safe storage adapters, credential and theme stores. Theme persists separately in localStorage (`studio-theme`), defaults dark, and toggles on login/header. Shadcn tokens, custom panels and form controls support both modes; video-brand preview colors remain independent.
- BrowserRouter now replaces HashRouter. Express serves the shell only on known dashboard paths; /v1 auth and unknown route errors are preserved. Legacy known /#/ routes redirect client-side via replaceState. Update navigation in App.tsx, StudioLayout.tsx and server page allowlist together.
- Verified 63 unit tests, typecheck, production build, 10 saved Postman requests / 20 assertions. Browser checked dark overview/dialog/settings, persisted theme, authenticated refresh on /videos, and logout+reload. Final contrast fixes cover logo editor/color controls and selected format. No publishing or paid generation occurred.


## Production creation and phase timeline — 2026-12-05

- CreateJob defaults to a visible Production choice only when live flag, OpenAI key/model and ElevenLabs key/voice are configured; otherwise keeps workspace defaults. Production selects OpenAI + ElevenLabs and 75-second Short / 180-second explainer target, up to 8 scenes. Preserves saved voice/model, selected brand/channel and config. Source prompt v3 remains unchanged; quality is advisory, not guaranteed. No provider request occurs until submission.
- lib/production.ts has pure preset/readiness/timeline projection helpers. Components/ProductionTimeline displays 7 actual coarse server phases with animated active state, approval wait, failure and completion. Desktop horizontal/mobile vertical, reduced-motion supported. No invented percentage/ETA; word timing is grouped with speech because backend produces them together.
- JobDetail still polls every 3 seconds; CreateJob validates Zod contract before submitting, blocks incomplete live configuration and unavailable profiles, and exposes summary/profile management link. Advanced providers/duration are collapsible. Audio approval remains mandatory; target channel is destination metadata, not OAuth or publication.
- 67 tests passed; typecheck/format/build deployed. Four mock end-to-end assertions via scripts/test-creation.ts: snapshot brand/channel, preview gate, protected verified MP4, rendered brand config. Job 381fc052-04e4-422c-b9b6-4eebdaa63e61 remains for inspection; temporary test brand/destination removed, immutable job snapshots retained. 20 saved Postman assertions passed.
- Browser inspected live rendering timeline and creation brand/destination selections without submitting paid generation; mobile vertical timeline checked. No new live OpenAI/ElevenLabs call or publishing. User still needs to save their actual destination in Brands & channels.

## Video deletion — 2026-12-05
- Delete is available in library grid/list and job detail, with permanent-deletion confirmation. Queued/running jobs cannot be deleted.
- DELETE /v1/jobs/:id atomically claims completed/failed/awaiting_audio_approval → deleting and increments revision. Cleanup removes only output/jobs/<UUID>, refuses symlink parents, hides media immediately, then sets deleted tombstone. Retry DELETE after cleanup failure.
- Keep tombstones/idempotency keys to prevent regeneration on stale POST replay (410); deleted rows excluded from library/counts/GET. Shared public/audio, speech-cache, logos and queue audit metadata remain. Automations remain enabled but lastJobId is cleared when applicable. No external YouTube deletion.
- Files: src/server/delete-job.ts, job-files.ts; dashboard/src/components/DeleteVideoButton.tsx. No schema migration required (status is string).
- Verified: 69 tests, TypeScript, Docker build; 9 disposable-fixture deletion API checks; 22 Postman assertions. Browser checked grid/list/detail confirmation and Cancel. No user-owned videos deleted. See output/checks/deletion.json.
- Before recreating worker, inspect running jobs and wait for them to finish. A service restart can interrupt rendering and mark it interrupted_requires_retry; do not restart active workers just to deploy dashboard/API edits.
- During deletion deployment, an existing LangChain/LangGraph render was interrupted by worker recreation. Recovered job 0293c818-aea9-4a53-a2bc-bfa38922c575 from saved prepared files with approved-audio hash verification and no provider calls: completed, 90.048 seconds, 1080×1920/30 FPS, full decode passed. Recovery log: output/deletion-render-recovery.log. Do not rerun the one-off recovery script; its claim is intentionally restricted to the interrupted revision/state.

## Latest scope: storage, accounts, music and YouTube — 2026-12-05
- User explicitly authorized all four features, superseding earlier steps-1–3/deferred notes. Docker-only execution remains mandatory. No public upload authorization exists.
- MinIO runs from official source release RELEASE.2025-10-15T17-29-55Z built by docker/Minio.Dockerfile; community upstream archived. Private bucket, persistent minio_data volume, console localhost:9001, S3 internal only. AWS SDK S3 client 3.1185.0 (Node >=20) avoids vulnerabilities found in MinIO JS SDK. Dependency audit zero after replacement.
- src/server/integrations/{s3-client,storage,object-response}.ts handles private objects/range streams. API media reads MinIO first with local fallback for old missing objects. Pipeline archives job artifacts plus shared narration; uploads archive logos/music. Keep local working files. Delete cleans job object prefix before local directory; shared assets stay.
- scripts/archive-storage.ts copied 6 existing stable job directories and 169 shared files; local files preserved. Standalone CLI renders outside output/jobs remain local.
- Migration 202612050004_extensions adds ProviderAccount, MediaAsset, YoutubeConnection, OAuthAttempt, Publication. Provider accounts and OAuth/session tokens use AES-256-GCM with context binding. CREDENTIAL_ENCRYPTION_KEY is a stable 64-hex environment secret; it and random local MinIO credentials were added without exposing existing keys. Back up this key with database; never silently rotate.
- New /resources page manages provider accounts, music and OAuth connections. ResourceFields selects openaiAccountId/elevenlabsAccountId/music in video and automation forms. Secrets never enter job JSON/API responses/Zustand persistence. Existing jobs and automations can keep archived accounts/tracks; new selection rejects archived resources. No silent account failover.
- Music raw uploads <=30 MiB/30 min, validated by FFprobe, converted to stereo AAC 48kHz, metadata stripped; attribution retained in DB. Final MP4 mixes music with sidechaincompress/amix/limiter; audio preview stays voice-only. Current UI has a user-uploaded Lauren Duski - Jindupe.mp3 track; preserve it. QA generated tone is archived and retained for test-video inspection.
- OAuth needs user-supplied YOUTUBE_CLIENT_ID/SECRET and exact Web-client redirect http://localhost:3000/oauth/youtube/callback. Last check: not configured. User said they will configure .env. State is single-use/10min, tied to HttpOnly same-browser cookie; PKCE, offline refresh token, real channel ID from Google. Never expose refresh token or upload-session URL.
- YouTube publication has editable title/description/tags, privacy/schedule/kids/synthetic disclosure, saved artifact+channel+metadata approval hash, separate confirmation, worker upload status and encrypted resumable session. Optional SEO regeneration uses selected OpenAI account only on explicit UI action. Existing generation SEO is reused initially.
- ALLOW_YOUTUBE_PUBLISHING remains false. Enable only when the user is ready; per-video approval still required. Automations never auto-approve publication. No live OAuth consent, SEO generation or YouTube upload was performed during this milestone.
- Publisher is a separate SINGLE replica service. It checks artifact/channel identity, saves resumable session before chunks, queries byte offset on explicit resume, and records actual returned privacy. Fetch must use redirect:manual to handle Google 308 Resume Incomplete. Failure after possible initiation becomes uncertain; no new-session retry. Interrupted/no-session ambiguity needs manual YouTube inspection; do not reset/delete publication records blindly.
- Deletion is locked against queued/uploading/uncertain publication. Existing YouTube videos are never deleted by local Delete video. Uploaded means resource accepted, not processing or scheduled-release verification.
- Verification: 75 unit tests; 7 local integration groups (real private MinIO + Google HTTP simulation), 30 Postman assertions; actual mock music video job 3990969c-7e2f-43eb-814c-0289fb50315c completed (5 end-to-end checks including MinIO download with local MP4 absent). Synthetic landscape audio test measured music RMS ratio 0.267 while speech plays, 4.011s output/full decode passed. No new paid generation.
- Postman CLI signed out: owner/organization discovery skipped. Orbit integration brief and official Google docs consulted. Contract simulation stored in postman/mocks/youtube-contract and postman/simulations/youtube; compose.test.yaml shares loopback network with test tools. Production never uses mocks. Simulation status, not live Google behavior, is the evidence.
- Browser verified dark Resources page, fake-account creation (test account removed), video/automation selectors, real uploaded music selection without submitting, editable publishing screen, tags and disabled approval with missing connection/config. No console errors. User continued operating their dashboard during development; preserve their changes.
- Read docs/RESOURCES_AND_PUBLISHING.md for setup, recovery, caveats and commands. Do not restart running workers; verify active jobs first.
## Experimental visual study — 2026-12-05

- Latest user chose ChatGPT/Codex before Claude. No Anthropic integration or new paid generation was performed. Host Claude CLI exists but was not executed; Docker-only tooling rule remains.
- `src/video/experimental/` is a separate Remotion entry point. `samples/langchain-visual-study.json` and `src/domain/visual-study.ts` control graph nodes/edges/explicit step timing. Production video Root and dashboard are unchanged.
- Render: `scripts/render-visual-study.ts`; guide: `docs/VISUAL_STUDY.md`. Output `output/visual-study/langchain-langgraph-preview.mp4` is intentionally silent, 20s, portrait 1080×1920/30FPS; landscape stills were also reviewed. No speech timestamp sync or automated generation claim.
- Original job 0293c818-aea9-4a53-a2bc-bfa38922c575 contains factual errors: LangGraph described as visualization-only. Preserve original artifacts but do not reuse its narration for corrected educational content.
- 77 tests and typecheck passed; full MP4 decode passed. Await user visual feedback before adopting this style in production templates. No services restarted or user jobs changed.

### Visual study motion v2
- User accepted the first visual direction and requested stronger motion. Current renderer adds first-use reveals, spring entrances, directional arrowheads, packet trails, pulsing active nodes and 3.5% camera focus; brief fade/slide transitions preserve the 20-second timeline.
- Render script defaults to `output/visual-study-motion-v2/`; original `output/visual-study/` remains preserved. All timings remain illustrative, silent, and separate from production templates. Opposite-direction edge labels are suppressed while the other direction is active to prevent checkpoint-label overlap.

## Production focus diagrams — 2026-12-05

- User approved visual-study v2 and authorized production integration. `src/video/FocusFlow.tsx` is routed by `motion.diagramStyle` (default focus; classic preserves original Flow). Existing row/triangle layouts, branding and motion.enabled remain supported. Other template renderers remain unchanged.
- Diagram edges may have ordered exact narration `cue` phrases. `motion-timing.ts` resolves normalized Hindi/English phrases against aligned word starts, preserves pauses, and reports explicit estimated fallback for old/no-cue/mock/unmatched tracks. `scripts/render.ts` saves private `.motion.json` evidence beside props/MP4; classic records its own equal-frame-slot timing.
- Prompt v4 requests diagrams and cue phrases. Strict OpenAI wire cue is required-nullable; domain cue remains optional for old inputs. Do not claim live prompt compliance; no new paid call was made. Old inaccurate LangGraph narration remains unsuitable for reuse.
- Settings editor exposes Focus/Classic. GET settings now parses stored config to resolve defaults; frontend parses stored brand configs. Server-only `request-hash.ts` preserves pre-upgrade idempotency replay only when the new style was omitted; explicit changes still conflict. Never move Node crypto into contracts.ts, which the dashboard imports.
- Validation: 83 tests/typecheck; cached accepted Redis ElevenLabs audio used for separate 515-frame portrait/alternate-brand landscape renders, 17.173s container, full decode passed. `scripts/prepare-motion-review.ts`, `docs/PRODUCTION_MOTION.md`, `output/production-motion/` hold reproduction/evidence. No original MP4 overwritten.
- Deployed API/worker after checking no active jobs. Docker build/format and 31 Postman assertions passed. Browser verified Focus/Classic in brand editor without saving changes. Future OpenAI prompt compliance remains a live verification gate.

## Infographic milestone — 2026-12-05

- Added text `pipeline` and comparison `spotlight` variants to domain/config, wire generation, registry and dashboard. Comparison `rowCues` must match rows and narration order. Existing defaults unchanged; timer text falls back to cards. No new dependencies or executable AI actions.
- `src/domain/infographics.ts` resolves ordered timestamps with explicit estimated fallback. `src/video/Infographics.tsx` renders brand-aware stages/packets and balanced row emphasis. Existing quiz has a frame-driven draining countdown ring. These are linear MP4 participation prompts, not clickable interactions.
- Prompt v6 supports visual selection and cues; strict wire fields are required/nullable. Live OpenAI compliance is NOT verified. `scripts/render.ts` saves `.infographics.json`; review frames include cue states. Preserve original completed jobs and approval hashes.
- Docker typecheck/94 tests, 5 mock API checks and 33 saved Postman assertions passed. API/worker recreated only after checking no queued/running jobs. Browser confirmed Pipeline/Spotlight options without changing saved defaults; no console errors captured. See docs/INFOGRAPHICS.md and docs/VERIFICATION.md for artifacts and evidence.
- `scripts/test-infographics.ts` creates a disposable mock job, validates both scene variants and invalid cues, stops at audio approval, then deletes only that fixture. No paid provider work or publishing in this milestone.
- Final artifacts under `output/infographics`: `redis-final.mp4` (72.853s Short), `landscape-final.mp4` (15.936s alternate-brand demo), `chatgpt-final.mp4` (8.981s branded excerpt). All full-decode verified. Original job artifacts unchanged; these standalone CLI previews are not added to the dashboard library. Pass explicit `--config` when reproducing; CLI otherwise uses default demo config.

# Render asset recovery — 2026-12-05

- Cached Remotion bundles must refresh mounted `public/` media before rendering. Docker image-time public snapshots omit later uploaded logos and narration; this caused logo HTTP 404 and `render_failed` for job ee6c05aa-f81d-4cb0-ad34-a948d958aa09.
- `scripts/video-bundle.ts` copies current assets on cache hits; `tests/video-bundle.test.ts` covers post-build uploads/audio and refreshed content without replacing compiled files.
- Pipeline retries pass `--reuse-audio` when prepared data exists. Existing CLI identity/context validation remains mandatory. `scripts/retry-cached-render.ts` is an explicit operator preflight/retry helper, not automatic paid-provider retry or an approval bypass.
- Docker baseline 89 tests; fix 90 tests and typecheck passed. Separate 1924-frame portrait render passed full decode; logo and representative scenes reviewed. See docs/VERIFICATION.md for recovery evidence.
- Original ChatGPT job recovered to completed on attempt 3 using seven existing tracks; authenticated video download returned 206. Do not retry it again. API/publisher were not restarted and no publishing occurred.

