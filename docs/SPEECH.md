# Live narration and timestamp captions

Speech stays mock by default. Set `SPEECH_PROVIDER=elevenlabs` or pass `--provider elevenlabs` to speech preparation. This makes paid calls; generation's `--provider openai` is a separate choice.

Required environment variables: `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`. Optional `ELEVENLABS_MODEL_ID` defaults to the API's documented `eleven_multilingual_v2`. The configured voice must support the desired pronunciation; listen to the preview before approval. No secrets enter render props.

```sh
npm run prepare:sample -- --provider elevenlabs --input samples/redis-live-reviewed.json --config config/video.json --output public/redis-live.prepared.json
npm run render:sample -- short --input public/redis-live.prepared.json --config config/video.json --output output/redis-live-short.mp4
npm run verify -- short --output output/redis-live-short.mp4
```

For an AI-generated storyboard use its `video-config.json`, which has topic-neutral labels. The reviewed Redis fixture includes editorial improvements to the first live AI draft; this is not evidence that the generator autonomously produced the final content.

The adapter calls [ElevenLabs speech with timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps), requests MP3, converts to 48 kHz mono WAV and measures duration with FFprobe. Normalized character alignment is preferred, falling back to original alignment. Words retain real start/end times; highlight pauses between words. No time stretching or guessed alignment is used for live tracks. Mock tracks retain estimated captions.

Track validation rejects missing alignment, length mismatches, reversed/overlapping word times and words beyond measured audio. Each scene includes its measured speech plus 24 trailing frames. Quiz countdown/reveal follows speech.

Cache identity includes narration, voice, model, voice settings, output format and adapter version. Completed provider responses are saved privately under ignored `output/speech-cache/`; rerunning the same preparation can resume without rebilling completed scenes. Keep this folder private: it contains speech data. `--reuse-audio` additionally reuses compatible prepared tracks. Delete the corresponding response cache to deliberately request a fresh take.

HTTP 429/5xx receive at most three attempts with bounded backoff. Authentication failures stop immediately. Connection/timeout failures stop for explicit retry because the remote request may already have been billed. A failed provider response is never replaced silently by mock audio. Paid retries after remote failures may incur extra usage.

Known limits: voice quality requires listening review; target runtime is advisory; no music/ducking or automatic pronunciation evaluation. Speech preparation uses response caching rather than a production queue. Nothing is uploaded or approved for publishing.


## Current container workflow

Use the [Docker guide](DOCKER.md) for all runtime commands. The user accepted `eleven_v4` with Devanagari Hindi and Latin technical terms. Model/voice still come from environment variables; `.env.example` retains a documented multilingual-v2 default rather than assuming every account has v4. Optional stability/similarity/style values are validated in [0,1] and included in cache identity. The API requires approval of the first-scene preview hash before full speech/rendering. A maximum 100 ms final-word timestamp overrun can be clipped to measured audio end; larger/non-final overruns remain errors. Captions follow native-script speech words, not a guessed Roman transliteration.
