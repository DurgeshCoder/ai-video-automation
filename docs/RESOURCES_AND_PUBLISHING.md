# Object storage, accounts, music and YouTube

## Dashboard workflow
1. Open **Accounts & media**. MinIO should show Connected.
2. Add named OpenAI and ElevenLabs accounts. Keys are accepted once and encrypted using AES-256-GCM; only names, provider type and status are returned. To rotate, add a new account and select it for new work; archive the old account. Existing jobs and saved automations keep their selected account. There is no silent fallback to another paid account.
3. Upload music you have rights to use (up to 30 MiB and 30 minutes). Enter required attribution. Uploads are decoded with FFmpeg, stripped of input metadata and normalized to stereo AAC/48 kHz. Archive hides a track from new selections; existing videos retain it.
4. In **Create video** or an automation editor, select provider accounts, brand, target channel and optional soundtrack. Voice/model settings remain independently configurable. Music volume defaults to 12%; ducking defaults on. Voice preview is narration-only; final MP4 has looped music, sidechain ducking and a peak limiter. Attribution is included in suggested publishing descriptions and enforced on save.
5. After rendering, open the video → **Review YouTube publishing**. Review title, description, tags, destination, audience/disclosure settings, visibility and optional schedule. Existing generation already produces SEO; **Generate SEO with OpenAI (uses credits)** deliberately requests new structured metadata using that video's selected OpenAI account.
6. Save the draft, then explicitly approve the exact upload. Any metadata/destination change requires a new saved hash and approval. Audio approval alone never publishes. Automations generate videos and wait for audio review; they cannot approve publishing.

## MinIO
Compose builds official MinIO source tag RELEASE.2025-10-15T17-29-55Z and runs it with a persistent minio_data volume. The official community repository is archived; this pinned local integration is not a maintained upstream support commitment. The adapter uses pinned AWS SDK S3 client and path-style requests, so another S3-compatible deployment can be adopted later.

- Console: http://localhost:9001 (credentials from .env MINIO_ACCESS_KEY / MINIO_SECRET_KEY).
- S3 port is internal to Compose; the console binds localhost only.
- Bucket is private by default. Browser media uses authenticated API streams with byte ranges; no public bucket policy or credential-bearing media URL is generated.
- jobs/<uuid>/ contains MP4, preview, storyboard/SEO/config JSON, prepared data and render snapshots.
- assets/logos/, assets/audio/, assets/music/ contain shared branding, narration and uploaded tracks.
- Local output/audio/upload volumes remain render staging and caches. This is durable object storage plus local working files, not a completely stateless renderer.
- API playback reads MinIO first, with local fallback for legacy objects not yet copied. A storage outage is surfaced, not disguised as success.
- Deletion removes the job's object prefix before removing local files. Shared assets remain. Active/uncertain publishing prevents deletion. Local deletion does not delete a YouTube video.
- Back up PostgreSQL, MinIO volume, .env encryption key, uploads volume, output and audio together. Losing CREDENTIAL_ENCRYPTION_KEY makes stored accounts/OAuth tokens unreadable. Do not rotate it without re-encrypting stored values.
- Fresh setups must fill the encryption key (64 hex characters) and strong MinIO credentials in .env before starting.
- Production requires TLS, backups and application-scoped S3 credentials; the local Compose setup uses the configured MinIO administrator credentials.

Copy existing artifacts without removing local files:

    docker compose run --rm tools node --import tsx scripts/archive-storage.ts

Only stable API job directories and shared audio/logo assets are copied. Standalone historical CLI renders outside output/jobs remain local.

## Google OAuth setup
1. Create/select a Google Cloud project and enable **YouTube Data API v3**.
2. Configure the OAuth consent screen. For an external app in Testing, add your Google account as a test user.
3. Create an OAuth **Web application** client. Register the exact redirect: http://localhost:3000/oauth/youtube/callback
4. Set server environment variables YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_REDIRECT_URI. Keep the existing CREDENTIAL_ENCRYPTION_KEY.
5. Recreate API and publisher to pick up environment changes. Do not restart a worker during a render.
6. In Accounts & media, click **Connect YouTube with Google**, choose the intended channel identity and consent to upload/read-only channel scopes.
7. Callback validates expiring one-use state plus an HttpOnly same-browser cookie and uses PKCE. It obtains the real channel ID from Google, stores an encrypted refresh token and creates/updates the selectable destination. A manually entered handle alone is not a connected publishing destination.
8. Set ALLOW_YOUTUBE_PUBLISHING=true when ready to use per-video approvals, then recreate API/publisher. The implementation leaves it false locally; connecting a channel does not enable it.

Google testing-mode refresh tokens can expire; reconnect on authorization failure. An unaudited API project may have uploads restricted to private even when public visibility was requested. The returned actual privacy is displayed. Scheduling uses a future UTC timestamp, displayed/entered in the browser's local timezone, and uploads privately with publishAt. It requires at least ten minutes' lead time at approval.

**No live OAuth consent or YouTube upload was performed during implementation.** Local HTTP simulations verify the client and approval flow, not Google's acceptance of your project, quota, scopes or channel.

## Publishing recovery
The publisher is a separate single-replica Compose service. PostgreSQL records approval, artifact hash, metadata, destination, encrypted resumable session, state and returned video ID. It checks the channel identity and local MP4 digest again before transfer. One job has at most one publication record.

- A chunk failure moves to uncertain. **Resume existing upload** queries the same remote session for the committed offset and continues there; it never creates a new session.
- A failure before session initiation can be corrected by editing/saving the draft and approving again.
- A crash or ambiguous initiation with no saved session cannot safely auto-retry. Inspect YouTube Studio before manual reconciliation; the UI intentionally does not offer a fresh upload in this state.
- An expired/unknown session remains uncertain. Do not delete its database record and blindly upload again.
- Disconnect removes local authorization, not uploaded videos; revoke the app separately from Google account permissions if needed.
- Uploaded means YouTube accepted the resource. YouTube processing/moderation and eventual scheduled publication are external states, not guaranteed by a successful upload response.

## Verification commands
All commands run in Compose. Tests use disposable records, synthetic music and mock providers:

    docker compose run --rm tools npm run typecheck
    docker compose run --rm tools npm test
    docker compose -f compose.yaml -f compose.test.yaml up -d youtube-sim
    docker compose -f compose.yaml -f compose.test.yaml run --rm tools node --import tsx scripts/test-extensions.ts
    docker compose run --rm tools node --import tsx scripts/test-music-mix.ts
    docker compose run --rm tools node --import tsx scripts/test-music-creation.ts
    docker compose run --rm postman collection run postman/collections/studio --report-events=false
    docker compose -f compose.yaml -f compose.test.yaml stop youtube-sim

The simulation runner binds loopback; test tools share its network namespace via compose.test.yaml. Production services never use the simulation. Mock discovery from Postman's organization resources was unavailable because CLI is signed out. The stand-in is derived from official Google contracts and stored in postman/mocks/youtube-contract with its simulation context.

References: [MinIO source](https://github.com/minio/minio), [S3 SDK](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/client/s3/), [Google web OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [resumable uploads](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol), [video metadata](https://developers.google.com/youtube/v3/docs/videos), [FFmpeg filters](https://ffmpeg.org/ffmpeg-filters.html).
