# Docker Compose workflow

Docker Desktop / Docker Engine + Compose are the only host runtime requirements. All Node, FFmpeg, Chromium, tests, API, worker, Redis and PostgreSQL commands run in containers. The app image includes Hindi Noto fonts and an explicitly selected system Chromium executable on ARM64 and AMD64. Linux mock narration uses espeak-ng and is intentionally synthetic, not production voice quality.

## Start

Preserve your existing `.env`. For a new checkout copy `.env.example` to `.env`. Set keys/model/voice there. Do not put `.env` into the image. Start with:

```sh
docker compose up -d --build
docker compose ps
docker compose logs -f api worker
```

`migrate` runs Prisma migrations once before API/worker start. API binds only `127.0.0.1:3000`; PostgreSQL and Redis have no host ports. Default API token and DB password are local-development values. Replace both before server deployment; use a strong URL-safe PostgreSQL password because Compose interpolates it into the connection URL. The API is single-operator, not a multi-tenant service.

Persistent named volumes hold PostgreSQL and Redis AOF. Bind mounts `./output` and `./public/audio` hold generated artifacts/caches so they survive container replacement and can be previewed on the host. Back up these directories and PostgreSQL together. On a Linux host, create these directories and make them writable by container UID 1000. Do not use `docker compose down -v` unless intentionally deleting database/queue data.

```sh
docker compose stop
docker compose start
```

## Check

```sh
docker compose run --rm tools npm run typecheck
docker compose run --rm tools npm test
docker compose run --rm tools npm run format:check
docker compose run --rm tools npm run test:api
```

The API integration check uses real PostgreSQL, Redis, worker, mock providers and Remotion rendering. Live providers must be disabled for this test. It makes a private mock video; no paid requests or publishing.

## Pronunciation preview and full video

```sh
docker compose run --rm tools npm run prepare:sample -- --provider elevenlabs --preview --input samples/redis-hindi-reviewed.json --config config/video.json --output output/hindi-preview.prepared.json
```

Listen to the first track from the prepared JSON before generating all scenes. `ELEVENLABS_MODEL_ID`, voice ID, stability, similarity and style are environment settings. Hindi narration uses Devanagari; English technical terms retain Latin script. Captions use the same words as the speech alignment, including Hindi. The first scene's content-addressed speech cache is reused in full preparation.

```sh
docker compose run --rm tools npm run prepare:sample -- --provider elevenlabs --input samples/redis-hindi-reviewed.json --config config/video.json --output output/redis-v4.prepared.json
docker compose run --rm tools npm run render:sample -- short --input output/redis-v4.prepared.json --config config/video.json --output output/redis-v4-short.mp4
docker compose run --rm tools npm run verify -- short --output output/redis-v4-short.mp4
```

At most 100 ms of final-word timestamp overrun is clipped to the measured file end, only if that word starts inside the audio. Larger overruns, non-final overruns and words entirely beyond audio fail validation. Raw provider responses are retained for diagnosis. This does not shift earlier timestamps or time-stretch audio.

## API workflow

See [contract](API_CONTRACT.md). Submit a topic with bearer token and unique `Idempotency-Key`. Poll status, download the WAV at the returned authenticated preview URL, then send its exact `previewSha256` to `approve-audio`. The worker then synthesizes remaining scenes, renders and decodes the MP4 before marking complete.

Jobs default to mocks. For intentional paid API jobs set `ALLOW_LIVE_PROVIDERS=true` and explicitly select openai/elevenlabs in the request. Recreate both API and worker when changing environment values (`docker compose up -d --force-recreate api worker`). Existing audio approval is invalid if the speech model, voice, settings or storyboard changes.

PostgreSQL stores the job and an enqueue flag in one write. A worker dispatcher reconciles pending rows to unique BullMQ IDs; Redis downtime does not discard accepted jobs. Worker stages and checkpoints are durable. Failed jobs can be explicitly retried up to three execution attempts. Finished generation and completed speech responses are reused. A crash during a paid request remains ambiguous; stalled running work is marked failed for explicit retry rather than silently repeating spend. Queue history currently requires operational retention management; no deletion/list/cancel UI exists yet.

## Deployment boundary

This is a single-server Compose setup. Before exposing it beyond localhost, configure HTTPS/reverse proxy, strong secrets, backups, resource limits and monitoring. No R2, Telegram, YouTube publisher, n8n host or production rollout is included in this milestone. The HTTP API is suitable for a later n8n workflow. Audio approval only authorizes rendering, never public publication.


## Saved API checks and recovery

```sh
docker compose run --rm --build postman collection lint postman/collections/studio
docker compose run --rm postman collection run postman/collections/studio --report-events=false
docker compose run --rm tools node --import tsx scripts/test-recovery.ts
```

The saved Postman collection has six assertions for health/auth/validation. It uses the local development token by default; set its `token` runtime variable to match your API if customized. The end-to-end `test:api` script has thirteen assertions and automatically approves only its own mock preview. It does not approve real user videos or enable live providers.

To repeat the controlled Redis outage check, first ensure no jobs are running, then:

```sh
docker compose stop redis
docker compose run --rm --no-deps tools node --import tsx scripts/test-recovery.ts enqueue-offline
docker compose start redis
docker compose run --rm tools node --import tsx scripts/test-recovery.ts check-recovery
```

Always restart Redis even if the enqueue check fails. Recovery ends at audio preview, with no render or publication approved. Reports are saved to `output/checks/`. Postman workspace metadata is local and collection checks run with remote run events disabled.

## Object storage and publisher
Compose now includes MinIO (official source build, persistent minio_data, localhost console 9001) and a single publisher process. Fill the new environment variables in .env.example before fresh startup. API/worker/publisher wait for MinIO health. Existing local deployments have generated MinIO credentials and a stable credential encryption key in .env; preserve and back them up. See [resources and publishing](RESOURCES_AND_PUBLISHING.md).
