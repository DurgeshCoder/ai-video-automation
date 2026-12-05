# AI Video Studio — Project Requirements

Status: agreed product direction; implementation pending verification.
Last updated: 2026-12-05.

## 1. Objective

Build an AI-powered platform that turns a single topic into a professional educational YouTube Short or explanation video. Default channel: **Learn Code With Durgesh**.

The platform must support reviewing and editing generated content before rendering, and human approval before publishing. Prior conceptual discussion is not evidence of implemented functionality.

## 2. Delivery scope

### First implementation milestone

Initialize a local TypeScript/React/Remotion video engine. Generate and render an educational sample on **How Redis Caching Works** from a validated JSON storyboard. Verify the real output using FFprobe and representative rendered frames. Use mock providers when credentials are unavailable.

### MVP

Topic → validated storyboard → editable script → Hinglish voiceover → timestamps → animated video → local MP4 preview.

The MVP must establish content quality, readable diagrams, narration quality and audio/video synchronization before introducing publishing automation. The first engine milestone is a subset of the MVP; it does not require the entire dashboard or live AI integrations.

### Full platform

Topic → AI storyboard → voiceover → timestamps → animated video → MP4 rendering → private cloud storage → Telegram approval → YouTube publishing/scheduling.

Both portrait Shorts and landscape explanations are required. Which format to prioritize for ongoing content, target video duration, production hosting and budgets remain configurable decisions, not assumed requirements.

## 3. Technology stack

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Language/runtime | Node.js + TypeScript | Shared application language and server runtime |
| Dashboard | React + Vite + Tailwind CSS | Projects, topics, script editing, previews, job progress and approval |
| Backend | Express.js | Authenticated APIs and orchestration |
| Video engine | React + Remotion | Deterministic scenes, animation and rendering |
| Media processing | FFmpeg + FFprobe | Mixing, encoding and media validation |
| Content generation | OpenAI Responses API with Structured Outputs | Script, storyboard and SEO metadata |
| Validation | Zod | Shared contracts and external input validation |
| Speech | ElevenLabs Text-to-Speech with timestamps | Natural Hinglish narration and alignment data |
| Jobs | Redis + BullMQ | Background execution, retries and progress |
| Persistence | PostgreSQL + Prisma | Projects, artifacts, jobs and approval records |
| Storage | MinIO (S3 compatible, Docker) | Private audio, previews and MP4 artifacts |
| Review | Telegram Bot API | Preview delivery and approve/reject actions |
| Publishing | YouTube Data API v3 | Approved uploads and scheduling |
| Optional automation | n8n | Scheduled topic intake and external triggers |
| Deployment | Docker + Docker Compose | Reproducible service deployment |

Verify current official documentation and compatible versions when implementing each integration. Pin dependencies and commit the lockfile. All Remotion packages must use the same exact version.

## 4. Architecture

- Separate the dashboard, API and rendering worker. CPU-heavy rendering must not block API requests.
- Keep domain schemas, timeline calculations and provider interfaces independent of the UI and infrastructure.
- Use provider adapters for content generation, speech, storage, notifications and publishing. Mock implementations must satisfy the same contracts.
- Own the core pipeline in TypeScript. n8n may trigger or observe jobs; it must not be the only place where business rules or approval checks exist.
- Store project and durable job history in PostgreSQL; use BullMQ/Redis for execution and progress delivery.
- Render only validated JSON and prepared assets. Do not generate or execute arbitrary React/JavaScript from AI output.

## 5. Video and visual requirements

| Property | Requirement |
| --- | --- |
| Shorts | 1080 × 1920, portrait |
| Explanation videos | 1920 × 1080, landscape |
| Frame rate | 30 FPS |
| Deliverable | MP4, H.264 video and AAC audio |
| Language | Natural Hinglish narration; technical terms may remain English |
| Theme | Professional dark background with green accents |
| Branding | Learn Code With Durgesh; configurable channel name and assets |
| Visuals | Animated SVG technical diagrams and syntax-highlighted code |
| Captions | Word-by-word animation driven by speech timestamps |
| Editing | Scene transitions, audio/video synchronization and background music ducking |

Layouts must adapt to aspect ratio, maintain readable text and avoid clipping. Use locally available or bundled fonts/assets for reproducible rendering. Background music must be supplied or appropriately licensed and configurable.

## 6. JSON-driven scene templates

Every scene must have a stable identifier, a discriminated template type, validated template content and timing information. Define exact schemas during implementation.

1. **Title and hook:** topic, hook and emphasis text.
2. **Text explanation:** heading, explanation and highlighted terms.
3. **Animated architecture diagram:** nodes, edges, labels and ordered animation steps.
4. **Code explanation:** language, code, highlighted lines and explanation steps.
5. **Coding quiz:** question, options, countdown and answer reveal.
6. **Technology comparison:** compared technologies and comparison criteria.
7. **Features and benefits:** ordered features and corresponding benefits.
8. **Outro and subscribe CTA:** channel branding and configurable call to action.

Reject invalid types, missing required fields, broken diagram references, invalid timing and content that exceeds supported layout bounds before rendering. Provide clear validation errors rather than silently discarding content.

## 7. Functional requirements

### Project and content workflow

- Accept a topic, video format and configurable channel settings.
- Generate a structured script/storyboard and title, description and tags.
- Allow users to inspect and edit the script/storyboard before voiceover/rendering.
- Version content and artifacts so regenerated output cannot inherit approval from an earlier version.
- Validate structure automatically and support human factual review of educational content.

### Speech and timing

- Generate narration and normalize provider timestamps into a shared alignment format.
- Derive scene frame counts from actual audio duration and alignment, including deliberate pauses.
- Validate monotonic timestamps, word bounds and scene duration; handle rounding consistently at 30 FPS.
- Distinguish genuine provider alignment from mock or estimated timing in job metadata and documentation.
- Apply captions, transitions, music and ducking without cutting off narration.

### Jobs and reliability

- Track queued, running, completed, failed and cancelled work, with stage progress and actionable errors.
- Use bounded retries/backoff for transient provider failures; do not retry malformed input indefinitely.
- Preserve enough state to inspect failures and resume/retry safely.
- Prevent duplicate generation/publishing from repeated requests or job delivery.
- Record artifact metadata and hashes; clean temporary files safely.

### Storage, approval and publishing

- Keep cloud artifacts private and provide time-limited preview access where needed.
- Send Telegram previews with authenticated approve/reject controls.
- Bind approval to the exact artifact and publishing metadata. Changes require new approval.
- Never publish publicly or schedule public publication without explicit human approval.
- Keep publishing disabled by default. Test integration behavior with mocks/private test uploads as appropriate and authorized.
- Handle OAuth token protection, upload failures, duplicate prevention and explicit scheduling timezones.

### Dashboard

- Provide topic creation, project history, script editing, generation controls, progress, error display, video preview and approval state.
- Expose job identifiers and retry actions without exposing API keys or internal secrets.

## 8. Security and operational requirements

- Keep deployment secrets in environment variables; maintain a secret-free .env.example. User-managed provider accounts and OAuth refresh tokens are encrypted in PostgreSQL with an environment-held encryption key.
- Never expose server credentials in browser bundles, sample files or logs.
- Authenticate backend and external callbacks; authorize project and approval actions.
- Restrict media paths and external asset retrieval; validate uploaded/generated inputs.
- Add structured logs with job correlation and redact sensitive values.
- Configure resource limits and concurrency for rendering workers.
- Production delivery includes health checks, database migrations, durable storage, backup/recovery guidance and deployment documentation.

## 9. Development phases and acceptance gates

| Phase | Deliverable | Required evidence before completion |
| --- | --- | --- |
| 1 | Remotion video engine | Redis sample MP4 rendered; types/tests pass; dimensions, FPS, duration and streams verified; frames inspected |
| 2 | Dynamic JSON animation engine | All eight templates validated and rendered with representative fixtures in both formats |
| 3 | AI storyboard and SEO | Structured Outputs adapter plus mock; schema, failure and retry tests |
| 4 | ElevenLabs voiceover | Speech adapter plus mock; narration files and timestamp response validated |
| 5 | Synchronization | Audio-derived timeline, timestamp conversion and drift/rounding tests |
| 6 | Captions and editing | Caption, transition, branding and ducking validation; visual and audio review |
| 7 | API and automation | Express, BullMQ, PostgreSQL and optional n8n flow; job lifecycle and failure tests |
| 8 | Telegram approval | Private preview, authenticated artifact-bound approval and rejection tests |
| 9 | YouTube publishing | Approved upload/scheduling flow; duplicate and unauthorized publishing prevention tests |
| 10 | Production deployment | Docker/Compose startup, health checks, persistence and recovery smoke tests |

Dashboard capabilities should be introduced alongside the corresponding pipeline stages. Record actual progress and evidence in `PROJECT_PLAN.md`.

## 10. Initial Redis sample acceptance criteria

- Teach cache-aside behavior: cache lookup, miss, database read, cache population and subsequent hit.
- Explain TTL/expiry and the need to manage stale data; do not promise universal performance figures.
- Include channel branding and readable animated technical visuals.
- Validate storyboard before rendering and produce a playable local MP4.
- Verify 30 FPS and the selected full-resolution aspect ratio; smoke-test the second format.
- Inspect representative scenes for clipping, readability and diagram correctness.
- If narration is mocked, document the provider and timing limitations clearly. Do not claim production Hinglish or exact alignment quality from a mock.
- Document commands, output location, environment requirements and observed test results.

## 11. Definition of done

A phase is complete only when its working code, relevant tests, execution evidence, documentation and known limitations are recorded. Code scaffolding, conceptual discussion or a successful mock alone does not prove a live integration works. No part of this document grants public publishing approval.

## Scope expansion — 2026-12-05
User authorized MinIO, selectable encrypted provider accounts, uploaded music with ducking, and YouTube OAuth/publishing. Earlier steps-1–3-only restrictions are superseded for these features. Public publication still requires separate per-video approval.
