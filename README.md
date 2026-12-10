# Container-first quick start

Steps 1–3 now run through Docker Compose: corrected pronunciation/video, audio-preview approval, and the Express + BullMQ + Redis + PostgreSQL backend. No public publishing is included.

```sh
docker compose up -d --build
docker compose run --rm tools npm run test:api
```

Admin dashboard: **http://localhost:3000**. Sign in with your `.env` `API_TOKEN` (local default: `local-development-token-change-me`). See [dashboard guide](docs/DASHBOARD.md) for the shadcn UI, multiple brands, YouTube destination selection, templates, providers, video approval and topic automations. Saved YouTube destinations are not OAuth connections; publishing remains disabled. Existing `.env` is read at runtime, never copied into the image. Mock providers are the API default; enable live providers explicitly for paid jobs.

- [Docker setup and operational commands](docs/DOCKER.md)
- [API contract and approval lifecycle](docs/API_CONTRACT.md)
- [Verification evidence](docs/VERIFICATION.md)
- Corrected local video: `output/redis-v4-short.mp4`
- Viewer-participation Redis Short: reproduction and editorial notes in [Video quality guide](docs/VIDEO_QUALITY.md).
- Create video offers Production/Test choices and an animated server-phase timeline, with brand/channel snapshots and audio approval before full rendering.
- Dark/light theme switch and Zustand session persistence keep login across tab refreshes; logout clears the saved token.
- Dashboard now uses React Router + Zustand with a redesigned shadcn workspace, approval queue and grid/list video library. Bookmark pages such as `http://localhost:3000/videos`.
- Brand editor supports uploaded logos, full color palette reset/undo and draft discard; see [dashboard guide](docs/DASHBOARD.md).

The earlier host CLI examples below document the original development workflow. Use the equivalent `docker compose run --rm tools ...` commands from the Docker guide for this project going forward.

---

# AI Video Studio

JSON-driven educational video generation for **Learn Code With Durgesh**.

## Current delivery

Phases 1–2 engine: Zod storyboard validation, React/Remotion scenes, portrait and landscape compositions, a Redis cache-aside sample, local mock speech, estimated word captions, H.264/AAC rendering, local job records and media verification.

Implemented scene types: title, text, architecture diagram, code, quiz, comparison, features and outro. The full showcase and quiz timing rules are documented in [TEMPLATES.md](docs/TEMPLATES.md). The React/Tailwind admin dashboard and Docker backend now manage this engine. OpenAI and ElevenLabs live generation have been verified in subsequent milestones. Cloud uploads and publishing remain unimplemented.

## Requirements

- Node.js 22 or newer, npm.
- FFmpeg and FFprobe on PATH.
- macOS with the `Aman` system voice for the included credential-free speech adapter (`say -v '?'` lists voices).
- Remotion needs Chrome Headless Shell, downloaded on first render. Alternatively set `REMOTION_BROWSER_EXECUTABLE` to a compatible Chromium executable.
- On other systems, provide `public/redis.prepared.json` and corresponding WAV files using the contract in `src/domain/storyboard.ts`. The local speech adapter fails explicitly on unsupported platforms.

## Quick start

```sh
npm ci
npm run typecheck
npm test
npm run prepare:sample
npm run configure
npm run render:sample -- short
npm run verify -- short
npm run studio
```

To render and verify the landscape version:

```sh
npm run render:sample -- landscape
npm run verify -- landscape
```

Studio reads validated preview props; run `prepare:sample` and then `configure` first. Select VideoShort or VideoLandscape in the Studio. Edit `samples/redis.json`, regenerate speech and render to change the content. Studio is a developer preview, not the planned product dashboard.

## Outputs

- `public/audio/*.wav`: per-scene local mock narration, 48 kHz mono.
- `public/redis.prepared.json`: validated storyboard and measured audio durations.
- `output/redis-short.mp4`: 1080×1920 at 30 FPS.
- `output/redis-landscape.mp4`: 1920×1080 at 30 FPS.
- `output/<video-name>-scene-*.png`: representative full-resolution scene frames.
- `output/job-<uuid>.json`: local status, errors, output hash and render metadata.
- `output/<video-name>.mp4.verification.json`: FFprobe stream evidence.

Do not run simultaneous renders of the same format: sample output names are fixed. Database-backed jobs, concurrency controls and restart recovery belong to Phase 7. Failed renders retain their job records; rerunning starts a new local job. No network-provider retries are needed in this milestone.

## Project structure

```text
src/domain/       Zod contracts and pure timeline calculations
src/providers/    Local speech adapter and provider interface
src/video/        Composition registration and React scene rendering
samples/          Editable source storyboard
scripts/          Audio preparation, rendering and verification
tests/           Domain validation and timing tests
```

## Timing and quality limits

Scene length is the measured WAV duration rounded up to a frame, plus 24 frames of padding. Narration therefore fits within each scene. Caption word boundaries are evenly estimated over the audio duration: this validates the animation path but is not true word alignment. The local voice pronounces Romanized Hinglish with imperfect diction; it does not demonstrate production ElevenLabs quality.

Diagrams animate the cache-aside request flow; the application writes database results into Redis. The example code uses illustrative database APIs. Cache TTL limits lifetime; invalidation/refresh is still necessary to manage stale values.

The default theme uses local system Arial and no network assets. Production font packaging, actual timestamp alignment, background music/ducking and richer transitions are subsequent milestones. The revised visuals include spring-based title entrances, orbiting Redis hero cards, moving request packets, progressive code-line focus, a clearly labeled illustrative TTL countdown, staggered cards and compact animated captions. Animation steps and code focus are still approximate, not driven by speech alignment.

## Configuration and safety

`.env.example` lists generation settings and planned integrations. The generation CLI loads `.env`; mock rendering requires no keys. Never put credentials in Remotion props or frontend code. Publishing is unimplemented and must remain disabled until explicit artifact-specific approval is available.

Review Remotion's current licensing terms before commercial deployment: https://www.remotion.dev/license

## Documentation checked

- [Server rendering](https://www.remotion.dev/docs/renderer/render-media)
- [Composition selection](https://www.remotion.dev/docs/renderer/select-composition)
- [Dynamic metadata](https://www.remotion.dev/docs/calculate-metadata)
- [Audio](https://www.remotion.dev/docs/html5-audio/)

All Remotion packages are pinned to 4.0.548. See `PROJECT_REQUIREMENTS.md` for scope, `PROJECT_PLAN.md` for execution evidence and remaining milestones, and `AGENTS.md` for development rules.

## Verified execution

Both full-resolution samples were rendered and decoded successfully on 2026-12-05. Type checking and all initial seven tests passed. See [verification evidence](docs/VERIFICATION.md) for visual review, audio measurements and limitations.

Visual revision: the original renders are preserved under `output/v1/`; the updated exports are also copied to `output/redis-short-v2.mp4` and `output/redis-landscape-v2.mp4` for comparison.

## JSON customization

Edit [config/video.json](config/video.json) for branding, palette, captions, motion, visibility and template variants. Bottom progress markers are now disabled by default. Content-specific labels, node icons, hero cards, timers and filenames live in [samples/redis.json](samples/redis.json).

```sh
npm run render:sample -- short --config config/minimal.json --output output/custom-short.mp4
npm run verify -- short --output output/custom-short.mp4
npm run configure -- --config config/minimal.json
npm run studio
```

Configuration is reloaded on every render; the same prepared narration can be reused. Studio requires `configure` again after JSON changes. Full settings, content schemas, custom inputs and extension limits are documented in [CUSTOMIZATION.md](docs/CUSTOMIZATION.md).

## Eight-template showcase

Phase 2 adds a real timed quiz with answer reveal, two-column comparison and feature/benefit cards. See [template schemas and render commands](docs/TEMPLATES.md). The showcase intentionally includes silent thinking time; answer explanation is visual only.

## Generate a storyboard and SEO

```sh
npm run generate -- --topic "How HTTP Works" --provider mock --target-seconds 45
```

This creates a unique job directory containing storyboard, SEO, topic-neutral video config and required-review metadata. Mock mode supports curated Redis/HTTP examples only. The OpenAI adapter supports arbitrary topics with an explicitly configured key/model, but live API verification remains pending. See [GENERATION.md](docs/GENERATION.md) for live configuration, retry behavior and the generation-to-render workflow.

For another coding agent, [AGENTS.md](AGENTS.md) contains the current implementation status, module map, commands, safeguards and next integration steps.

## Live voiceover

ElevenLabs speech with character timestamps and word-aligned captions is available. See [speech setup and reproduction](docs/SPEECH.md). Keep `.env` private. OpenAI generation and ElevenLabs speech are separately selected providers. The live Redis demo includes editorial polishing of the AI draft; music/ducking remains pending.

### Deleting a video
Open **Video library → Delete video**, or open a project's details and choose **Delete video**. Confirm **Delete permanently** to remove its MP4, preview and generated project directory. Running/queued jobs must finish first. If cleanup fails, choose **Retry deletion**.

Shared narration/audio cache, brand logos and automation schedules remain. Deleted projects cannot be restored; a database tombstone reserves the original request key. This action does not remove videos from YouTube.

Verify with `docker compose run --rm tools node --import tsx scripts/test-deletion.ts` (creates and removes only disposable fixtures).

### Accounts, MinIO, music and YouTube
Use **Accounts & media** to manage encrypted OpenAI/ElevenLabs accounts, upload licensed music and connect YouTube through Google OAuth. Create-video and automation forms now select those resources. Verified videos expose an editable publishing draft with a separate artifact-bound approval.

Compose includes private MinIO and a single-replica publisher. Public publishing remains disabled until configured and explicitly approved per video. See [setup, security, recovery and verification](docs/RESOURCES_AND_PUBLISHING.md). MinIO console is localhost:9001; API/dashboard remains localhost:3000.
# Experimental visual preview

The 20-second LangChain/LangGraph animation study and Docker reproduction command are documented in [docs/VISUAL_STUDY.md](docs/VISUAL_STUDY.md). It is a silent, isolated ChatGPT/Codex-authored preview; production generation is unchanged.

The motion-v2 preview adds progressive node reveals, directional packet trails, active-step focus and fade/slide transitions. The original preview is preserved for comparison; the rendering command now writes to `output/visual-study-motion-v2/`.

Production diagram templates now support the focus style and narration-word cues. Choose **Diagram animation → Focus** in presentation settings; choose **Classic** to retain the earlier renderer. See [production motion](docs/PRODUCTION_MOTION.md) for timing audits, fallback behavior and cached-audio verification commands.

# Cached render assets

Narration-synced infographics are available: **Pipeline** for ordered text steps, **Spotlight** for comparisons, and animated quiz countdown rings. Select layouts in Templates or the storyboard editor; generation prompt v6 can select them automatically. See [INFOGRAPHICS.md](docs/INFOGRAPHICS.md) for schemas, timing audits, mock checks and sample rendering.

The prebuilt Remotion bundle refreshes its `public/` assets before each cached render so newly uploaded logos and generated speech are available without rebuilding the image. Render retries reuse matching prepared audio; narration, voice identity and context cache keys still have to match.

For a failed ElevenLabs render, an operator can validate cached tracks without provider calls using `docker compose run --rm tools node --import tsx scripts/retry-cached-render.ts JOB_UUID`. Add `--retry` to submit the existing authenticated retry endpoint after validation; normal attempt limits and approval checks remain enforced. Rebuild the tools image after changing scripts.

