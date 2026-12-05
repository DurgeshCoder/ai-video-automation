# Educational video quality

The Redis engagement Short uses an editorially authored, validated storyboard in `samples/redis-engagement-reviewed.json` and independent visual defaults in `config/redis-engagement.json`. The original accepted Redis video is preserved. This example is not evidence that the AI generator produced an equally good script without editing.

## Structure used in this version

1. Start with a concrete problem: repeated reads of one product, without greeting or channel intro.
2. Show cause and effect: app checks Redis, fetches on miss, fills the cache, then reuses a hit. Separate scenes keep each action understandable.
3. Ask the viewer to predict the result. Narration asks only the question, followed by three seconds to think and three seconds for the visual answer.
4. Show a short illustrative code sample, then a limitation: cached prices can become stale. No fabricated benchmark or guaranteed consistency claim.
5. End with a useful recall pattern and one relevant question, rather than a long subscription pitch.

Prompt v3 requests this style for future generated drafts, including budgeting quiz time and avoiding reach/earnings promises. It does not enforce factual accuracy or guarantee an audience outcome. Target duration remains an estimate until measured narration exists.

## Reproduce in Docker

```sh
docker compose build tools
docker compose run --rm tools npm run prepare:sample -- --provider elevenlabs --input samples/redis-engagement-reviewed.json --config config/redis-engagement.json --output output/redis-engagement.prepared.json
docker compose run --rm tools npm run render:sample -- short --input output/redis-engagement.prepared.json --config config/redis-engagement.json --output output/redis-engagement-short.mp4
docker compose run --rm tools npm run verify -- short --output output/redis-engagement-short.mp4
```

For a visual-only edit with unchanged narration, add `--reuse-audio` to preparation when the existing prepared file is available. Rebuild the tools image after source edits.

Speech preparation uses the configured voice/model and existing response cache. It can make paid calls for uncached content. Nothing in these commands approves or publishes to YouTube. Preview frames include the quiz countdown and answer. Music is intentionally absent pending the user's licensed track.

The reviewed technical sources are [Redis cache-aside](https://redis.io/docs/latest/develop/use-cases/cache-aside/) and its [Node.js example](https://redis.io/docs/latest/develop/use-cases/cache-aside/nodejs/). The displayed database API is illustrative and not production-ready code.

Actual viewer retention, quiz participation and earnings have not been measured. Content changes should be evaluated against real channel analytics after the user separately approves publishing; analytics ingestion is not implemented.
