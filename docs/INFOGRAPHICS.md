# Narration-synced infographics

Text scenes accept `variant: "pipeline"`. Use this for an ordered process, with 1–4 concise `points` and matching `pointCues` copied from the narration in order. Prefer 2–4 stages and labels under 50 characters. The renderer reveals emphasis at the cue, moves a packet toward the next stage, and retains the final state during scene padding. Independent facts should use cards/list. Timer scenes retain their cards renderer.

Comparison scenes accept `variant: "spotlight"`, with the existing two columns and up to three rows. Optional `rowCues` must match the number of rows and occur in narration order. Both alternatives highlight together; no winner or quantitative bar is invented. Existing table/cards remain available.

Both variants inherit brand colors/fonts and respect motion disable. Missing/unmatched aligned cues use explicitly estimated timing. Each render writes `<prefix>.infographics.json` recording actual cue resolution, alongside the existing props and diagram motion audit. Representative cue frames are exported for review.

Select defaults in dashboard Templates, or override individual text/comparison layouts in the storyboard editor before script approval. OpenAI prompt v6 can choose these variants and supply narration cues using strict Structured Outputs. New wire fields are required/nullable; old saved domain storyboards remain compatible. This is validated template selection, never execution of AI-generated application code.

Quizzes retain their question → silent countdown → answer phases, now with a draining countdown ring. These are viewer participation prompts inside an MP4, not clickable buttons or recorded audience answers.

## Reproduce the Redis sample

`samples/redis-infographics.json` preserves the accepted Redis narration while adding an ordered fill pipeline, cue-driven request flows and a freshness comparison. The original accepted video and its approvals remain unchanged. Cached demo inputs under `output/infographics` are local artifacts, not source-controlled audio.

```sh
docker compose build api
docker compose run --rm tools npm run typecheck
docker compose run --rm tools npm test
docker compose run --rm tools node --import tsx scripts/render.ts short --input output/infographics/redis-enhanced.prepared.json --config output/infographics/redis-enhanced.config.json --output output/infographics/redis-final.mp4
docker compose run --rm tools node --import tsx scripts/verify.ts short --output output/infographics/redis-final.mp4
```

On a new installation, prepare this storyboard using the documented mock speech workflow in SPEECH.md before rendering. Do not implicitly regenerate paid speech. The ChatGPT excerpt and Redis demo reuse saved speech; their editorial visual choices do not prove live AI visual quality for arbitrary topics.

Implementation uses Remotion's deterministic [frame](https://www.remotion.dev/docs/use-current-frame) and [spring](https://www.remotion.dev/docs/spring) APIs. No new dependencies were introduced.

API regression: `docker compose run --rm tools node --import tsx scripts/test-infographics.ts` (mock-only disposable job; no full audio/render approval).
