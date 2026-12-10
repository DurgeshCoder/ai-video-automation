# Local API contract (before implementation)

Single-operator API, bound to localhost. All `/v1` endpoints require `Authorization: Bearer <API_TOKEN>`. No publishing endpoint exists. JSON bodies are limited to 64 KB and validated strictly. Errors are sanitized `{error: code}`.

- `GET /health`: 200 when PostgreSQL and Redis are reachable, otherwise 503.
- `POST /v1/jobs`: requires `Idempotency-Key` (8–128 safe characters). Body: `{generation: {topic, channel?, format?, targetSeconds?, maxScenes?, sourceNotes?}, storyboardProvider?: "mock"|"openai", speechProvider?: "mock"|"elevenlabs", config?: VideoConfig}`. Defaults are mock; live providers require server `ALLOW_LIVE_PROVIDERS=true`. 202 returns job. Same key+normalized body returns same job; changed body returns 409. Durable queued jobs survive Redis outage via dispatch reconciliation.
- `GET /v1/jobs/:id`: 200 job or 404. Response includes status, stage, attempt, sanitized error and artifact URLs; never provider credentials or filesystem paths.
- `POST /v1/jobs/:id/approve-audio`: `{previewSha256: string}`. Only the current awaiting-approval preview can be approved. 202 queues full speech/render, 409 on wrong state/hash. This approves narration for rendering only, never publication.
- `POST /v1/jobs/:id/retry`: `{}`; failed jobs only, maximum three execution attempts. Resumes saved generation/audio artifacts. Network/provider ambiguity may have incurred cost. 202 queues job; otherwise 409.
- `GET /v1/jobs/:id/artifacts/:kind`: authenticated download of `preview` WAV or completed `video` MP4; 404 until available. No arbitrary paths.

States: queued → running → awaiting_audio_approval → queued → running → completed. Failure becomes failed. Stages: generating, previewing, speech, rendering, verifying. All videos remain review-required and publishApproved=false. Jobs are sequential within a worker; configure resource capacity before scaling.

Validation: 400; unauthorized: 401; missing: 404; conflicting action: 409; too large: 413; unavailable database: 503. Redis downtime can leave accepted jobs queued; worker dispatch recovers them. n8n can call these HTTP endpoints later; hosting n8n, cloud storage, Telegram and YouTube are out of scope.


Example request body (send with authenticated POST and a new Idempotency-Key):

```json
{
  "generation": {"topic":"How HTTP Works","format":"short","targetSeconds":45,"maxScenes":4},
  "storyboardProvider":"mock",
  "speechProvider":"mock"
}
```

For the approval request, use the exact `previewSha256` from the job response after listening:

```json
{"previewSha256":"<current 64-character SHA-256 from the job>"}
```

Use a fresh idempotency key to request different content. A retry retains the existing request and approved provider/storyboard fingerprint; changing model/voice after preview requires a new job. Stale worker revisions cannot overwrite newer execution state.

## Admin dashboard extension

All management endpoints retain bearer authentication. Additive job fields include topic, format and request snapshot. GET `/v1/jobs?limit=50&offset=0&status=completed` returns `{items,total}` with validated pagination and optional status. GET `/v1/overview` returns live job counts and automation count.

GET/PUT `/v1/settings`: persisted default generation/providers, presentation config and non-secret model/voice settings; strict schema, no API key fields. Provider credentials remain environment-only. GET `/v1/integrations` exposes configured booleans and non-secret model/voice defaults, never key values. Live mode still requires server ALLOW_LIVE_PROVIDERS=true.

GET/POST `/v1/automations`; PUT/DELETE `/v1/automations/:id`; POST `/v1/automations/:id/run` with Idempotency-Key. Automation contains name, topics, intervalMinutes (15–10080), enabled flag (defaults false), and validated request snapshot. Enabling schedules its first run one interval later. Manual run works while paused. Due schedules rotate topics, create exactly one durable queued job per due occurrence in a transaction and skip missed intervals. All resulting jobs still wait for audio approval; no automatic render approval or publishing. Pausing/deleting stops future runs, not already-created jobs. Integration failures are recorded safely.

The dashboard is a same-origin static React app at `/`. API token is held only in browser memory; refresh requires sign-in again. Media is fetched with bearer auth into revocable blob URLs. No secret is baked into the browser build. Unknown API routes retain JSON 404 responses.

## Brand profiles and YouTube destinations

Authenticated `/v1/brands` and `/v1/channels` support GET lists, POST creation, PUT `/:id` updates. Brands contain `name`, full validated `config`, and `archived` (false by default). Channels contain `name`, `identifier` (YouTube @handle or UC channel ID), and `archived`; they are saved destinations, not authenticated YouTube connections. Archiving hides a profile from new selection but retains history. No DELETE or upload endpoint is added.

Job requests gain optional `brandId`, `youtubeChannelId`, and server-resolved `selection` snapshots. At initial job/automation creation, active IDs resolve on the server: brand config overrides request config and narration channel, while destination is metadata only. Unknown/archived selections return 400. Existing job replay compares the original normalized request hash before resolution, so editing a brand cannot break idempotency or alter old videos. Automation edits preserve snapshots when IDs are unchanged; changing IDs resolves a fresh selection. Scheduled jobs reuse the automation snapshot. Client-provided snapshot names/config cannot override server resolution. Legacy requests without IDs keep existing behavior. Publication remains disabled and requires a future explicit approval flow.

## Brand logo assets

POST `/v1/assets/logo` requires bearer auth and raw PNG/JPEG/WebP image bytes (Content-Type image/png, image/jpeg or image/webp). Limit 5 MiB and 16 million decoded pixels; animated images, SVG, invalid and truncated payloads are rejected. Images are decoded, auto-oriented, reduced to at most 1024×1024 and normalized to metadata-free PNG. Returns 201 `{path:"uploads/<sha256>.png",previewUrl:"/v1/assets/logos/<sha256>.png"}`. Invalid image/type → 400; oversized body → 413. GET `/v1/assets/logos/:file` is authenticated, only accepts hash PNG filenames, returns PNG or 404. Assets persist in a shared Docker uploads volume and are available to the rendering worker via public/. Upload does not save a brand: save the returned path in validated config.brand.logo using the existing settings/profile endpoint. Remove changes the draft reference, never deletes assets used by old jobs. No arbitrary path serving or external upload is introduced.


### Dashboard page routes
GET /videos, /profiles, /settings, /templates, /integrations, /automations and /brand serve the React shell (200 HTML). These contain no private job data; authenticated /v1 requests still supply it. Unknown API paths retain their JSON 404/authentication behavior. BrowserRouter handles client navigation; /brand redirects to /settings. Legacy /#/ links migrate to the equivalent clean path.

## Delete video
Authenticated `DELETE /v1/jobs/:id`: 204 after job-local artifacts are removed; repeated deletion returns 204. Unknown UUID returns 404, invalid UUID 400, queued/running jobs 409 `job_active`. Completed, failed and awaiting-audio-approval jobs may be deleted.
Deletion atomically fences retries/approvals using status and revision. Cleanup failure returns 503 `delete_cleanup_failed`; retry DELETE to finish. Deleting jobs remain visible for retry but cannot serve media. Deleted jobs disappear from lists, counts and GET/artifacts. Original idempotency keys remain reserved (POST replay returns 410). A small database tombstone, shared speech cache/audio and uploaded branding remain; only output/jobs/<id> is removed. This does not delete YouTube uploads or disable automations.

## Extension contracts (implementation milestone)
- Provider accounts: GET/POST /v1/provider-accounts; PATCH /:id for name/archived. Secrets accepted only on creation, encrypted at rest, never returned. IDs select immutable credentials per job/automation. No automatic account switching.
- Music: authenticated raw POST /v1/media/music with audio body <=30 MiB, name/attribution/license-confirmed query parameters; GET /v1/media lists private assets; GET /v1/media/:id/content streams playback. Validated and normalized audio only. Optional job music {assetId, volume, ducking}; archival prevents new selection without breaking snapshots.
- YouTube: POST /v1/youtube/connect returns consent URL; GET /oauth/youtube/callback consumes expiring single-use state tied to HttpOnly browser cookie. Offline credentials encrypted; channel ID comes from Google's mine=true response. GET /v1/youtube/connections returns public connection status; DELETE /:id disconnects locally.
- GET/PUT /v1/jobs/:id/publication reads/edits draft, destination, privacy, schedule and metadata. POST /seo generates structured SEO with selected OpenAI account only on explicit request. POST /approve requires exact draft approval hash and confirm=true; queues only with deployment publishing enabled and completed matching MP4. No automation can grant publishing approval.
- Publication worker stores encrypted resumable session before sending media, checks remote offset before retry, records returned video ID and actual privacy. Ambiguous expired sessions block fresh uploads to avoid duplicates. GET includes safe job state. POST /resume continues existing upload session. No secret URLs/tokens exposed. Deleting a video blocks while publication queued/uploading/uncertain.
- MinIO bucket private; app bearer auth protects reads. Rendering retains local staging/cache; job and asset copies are durable in MinIO. Object cleanup precedes local deletion; failure remains retryable.
## Narration motion compatibility — 2026-12-05

Presentation configs now accept optional `motion.diagramStyle: "focus" | "classic"` (default focus). Existing callers may omit it. New fields are returned in resolved settings/config snapshots; no route, authentication or publishing behavior changed. Diagram storyboard edges accept optional `cue` (1–100 characters); if any cue is supplied, every edge must have a non-overlapping phrase from narration, in narration order. Historical no-cue storyboards remain valid. OpenAI's private wire schema uses required nullable cue and normalizes null away. See docs/PRODUCTION_MOTION.md for actual versus estimated timing and render audit artifacts.

## Script review, cue sync & pacing extension

- `JobRequestSchema` accepts optional `reviewScript` (boolean, defaults `false` for API compatibility). When `true`, jobs pause after storyboard generation at `status: "awaiting_script_approval"` (`stage: "script_review"`) before generating voiceover.
- `GET /v1/jobs/:id/storyboard`: authenticated read of `{storyboard, seo, review, editable}`. Returns 404 if not generated yet or deleted.
- `PUT /v1/jobs/:id/storyboard`: validates `{storyboard, seo?}` against `StoryboardSchema`, `SeoSchema`, and `validateLayoutBounds` (overflow returns 400 `layout_overflow`). Allowed when `status` is `awaiting_script_approval`, `awaiting_audio_approval`, or `failed`; editing while `awaiting_audio_approval` clears old preview hashes and re-queues Scene 1 voice preview.
- `POST /v1/jobs/:id/approve-script`: `{}`; transitions `awaiting_script_approval` → `queued` (`stage: "previewing"`, `phase: "preview"`).
- `VideoConfigSchema.motion` adds optional `scenePaddingFrames` (4–30, default `12`) and `brand.fontFamily` adds `"Noto Sans"` (default) and `"DejaVu Sans"`.
- `text` scenes accept optional `pointCues`, `code` scenes accept optional `lineCues`, and `features.items` accept optional `cue` in narration order.

# Infographic selections (additive)

Scene `captionWords` optionally provides one Roman Hinglish display token per whitespace-separated narration token. Native-script narration and cues remain speech-only. Invalid counts, whitespace inside display tokens, Devanagari display tokens, or mismatched prepared alignment fail validation. Old scenes without this field retain original captions. Hero symbols additionally support `document`, `network`, and `tokens`. New OpenAI drafts require populated hook/outro heroes and English display labels; one existing bounded repair attempt handles violations.

Existing storyboard/settings endpoints accept `text.variant: pipeline` and `comparison.variant: spotlight`, with the same variants available in `config.templates`. Comparison scenes may include `rowCues`: one exact, ordered narration phrase per row. Missing cues retain estimated timing; invalid counts/order are rejected by storyboard validation. Existing cards/list/table inputs and defaults remain valid. Text scenes with a timer retain the cards renderer so the timer is not lost. No executable actions or external asset URLs are introduced.

