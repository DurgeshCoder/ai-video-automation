# Production diagram motion

The accepted visual study style now runs in the production diagram registry through `FocusFlow`. It supports both existing two/three-node layouts (`triangle`, `row`), configured brand colors, progressive reveals, spring entrances, directional arrowheads, packet trails, pulse rings and subtle camera focus. This milestone covers diagram scenes; it does not turn arbitrary topics into arbitrary new animation code or redesign all eight templates.

## Settings and compatibility

`motion.diagramStyle` accepts `focus` (default) or `classic` (original renderer). The dashboard's Captions & motion section exposes this choice. `motion.enabled: false` disables reveal/zoom/pulse/travel; all nodes and routes remain visible. `motion.transition` retains the existing slide/fade/none options. No existing MP4 or saved storyboard is rewritten. Re-rendering an old config without `diagramStyle` uses the new default; set `classic` to reproduce its former diagram style.

## Narration cues

Each diagram edge may have a `cue` string copied from the scene narration. If any cue is supplied, every edge needs one, in narration order, with no overlap. Zod rejects missing, invented or out-of-order cues before rendering. Punctuation/case normalization preserves Hindi characters and vowel marks.

With aligned ElevenLabs words, each edge begins at its cue's actual start timestamp and ends at the next cue (last edge ends at the measured audio duration). The active state holds through pauses. No new TTS request is needed when adding cues to unchanged reviewed narration.

Legacy scenes without cues, mock estimated speech, or unmatchable aligned transcripts use explicit estimated equal slots. They never report aligned synchronization. Render CLI saves `<video-prefix>.motion.json` with the actual source, reason and step times per diagram. This file is part of the private job archive. `classic` remains the old equal-frame-slot renderer and reports estimated timing. The report also records whether motion is enabled.

OpenAI prompt v4 requests mechanism diagrams and exact ordered cues. The strict wire schema requires `cue` on every edge and allows null; normalization removes null before domain validation. Existing domain JSON without cues remains accepted. Live prompt compliance has not yet been tested with a new paid request.

## Reproduction with existing approved audio

```sh
docker compose run --rm tools node --import tsx scripts/prepare-motion-review.ts
docker compose run --rm tools node --import tsx scripts/render.ts short --input output/production-motion/short.prepared.json --config config/redis-engagement.json --output output/production-motion/redis-synced-short.mp4
docker compose run --rm tools node --import tsx scripts/verify.ts short --output output/production-motion/redis-synced-short.mp4
docker compose run --rm tools node --import tsx scripts/render.ts landscape --input output/production-motion/landscape.prepared.json --config config/minimal.json --output output/production-motion/redis-synced-landscape.mp4
docker compose run --rm tools node --import tsx scripts/verify.ts landscape --output output/production-motion/redis-synced-landscape.mp4
```

The preparation script requires the existing accepted `output/redis-engagement.prepared.json` and cached audio. It writes separate two-scene review props; it does not overwrite the accepted full Redis video. The landscape check uses alternate branding and row layout.
