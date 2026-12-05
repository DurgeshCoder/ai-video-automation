# Customize a video without editing React

The renderer separates **content** (`samples/redis.json`) from **presentation** (`config/video.json`). Defaults live in `src/domain/config.ts`; individual settings may be omitted. Unknown configuration keys and unsupported variants are rejected, so misspellings do not silently do nothing.

## Everyday workflow

1. Edit `config/video.json` for branding or styling. No voice regeneration is needed.
2. Render using the selected file:

```sh
npm run render:sample -- short --config config/video.json --output output/my-short.mp4
npm run verify -- short --output output/my-short.mp4
```

For the alternate brand and templates:

```sh
npm run render:sample -- landscape --config config/minimal.json --output output/my-landscape.mp4
npm run verify -- landscape --output output/my-landscape.mp4
```

`--input` accepts another prepared storyboard file. `--output` sets an MP4 path. The renderer saves resolved content/configuration alongside the output as `.props.json`, plus per-scene PNGs. Verification reads that exact snapshot. Job records include its hash.

## Studio preview

```sh
npm run configure -- --config config/minimal.json
npm run studio
```

After changing a config, run `configure` again to refresh `public/preview.prepared.json`. The source JSON is not a live dashboard; configuration changes must be refreshed and MP4s must be rerendered. Compositions are named `VideoShort` and `VideoLandscape`.

## Settings

| Group | Supported settings |
| --- | --- |
| `brand` | `channelName`, `logo`, `logoText`, `headerLabel`, `sectionLabel`, `fontFamily` |
| `theme` | Six-digit hex values for `accent`, `secondary`, `background`, `surface`, `surfaceRaised`, `text`, `muted`, `border`, `onAccent`, `glow`, `keyword`, `number` |
| `layout` | `showLogo`, `showChannelName`, `showHeaderLabel`, `showSectionLabel`, `showSceneNumber`, `showBottomProgress`, `showTitleUnderline` |
| `layout` sizing | `titleScale` (0.8–1.1), `contentScale` (0.8–1.0) |
| `layout.background` | `solid`, `glow`, `dots` |
| `captions` | `enabled`, `wordsPerGroup` (1–5), `style` (`boxed`/`plain`), `fontSize` (28–46), `highlightActiveWord` |
| `motion` | `enabled`, `transition` (`slide`, `fade`, `none`) |
| `templates` | `hero`: `orbit`/`minimal`; `diagram`: `triangle`/`row`; `code`: `editor`/`minimal`; `text`: `cards`/`list`; `quiz`: `cards`/`compact`; `comparison`: `table`/`cards`; `features`: `cards`/`list` |
| `labels` | `step` (e.g. STEP or ACTION), `quizReady`, `quizThink`, `quizAnswer` |

The bottom progress indicators are **off by default**. They are timeline markers, not clickable navigation in an MP4. Set `layout.showBottomProgress` to true to restore them.

`motion.enabled: false` disables decorative motion and moving packets. Semantic states still advance with the narration (current diagram step, highlighted code line, timer and caption words). `transition: none` removes scene entry/exit transitions; it does not disable other animation.

Fonts currently support installed Arial, Verdana, Georgia and Trebuchet MS. Other fonts require adding a bundled font loader; arbitrary font names are rejected to prevent silent fallback. Font metrics and long text still need visual review.

## Brand assets

Place a trusted image in `public/branding/`, then use a relative path:

```json
{
  "brand": {
    "channelName": "My Coding Channel",
    "logo": "branding/my-logo.png",
    "headerLabel": "ENGINEERING",
    "sectionLabel": "EXPLAINED"
  },
  "layout": { "showBottomProgress": false }
}
```

Supported image extensions: PNG, JPG, JPEG, WebP and SVG. Remote URLs, traversal paths and assets resolving outside `public/` are rejected. If no logo is supplied, `logoText` is used. Hide it with `showLogo: false`. Omit `brand.channelName` to use the storyboard's channel name.

## Per-scene content and overrides

- All scenes: `title`, `narration`, optional `sectionLabel`, `highlightWords`.
- Title/outro: `subtitle`, optional `hero` with `title`, `subtitle`, `symbol` (`stack`, `code`, `image`), optional local `image` and up to three `cards`. Omit `hero` for text-only content; use an empty `cards` array to hide floating labels.
- Diagrams: each node has `id`, `label`, optional `subtitle` and `icon`. Edges specify `from`, `to`, `label`. `packetLabel` replaces the sample key label. There are no special node IDs like `redis` in the renderer.
- Code: `filename`, `code`, `note`.
- Text: `points`, optional `timer` with `seconds`, `label`, `note`, `unit`. Omit the timer for a normal explanation. The timer spans the scene, so its note must explain when it is illustrative.
- Optional `variant` on a scene overrides the corresponding global template setting. Unsupported combinations are rejected: e.g. `variant: "row"` is valid only on diagram scenes.

Example title for another topic:

```json
{
  "id": "http-intro",
  "type": "title",
  "title": "How HTTP Works",
  "subtitle": "A request and a response",
  "narration": "Client server ko request bhejta hai.",
  "highlightWords": ["HTTP"],
  "sectionLabel": "NETWORKING",
  "variant": "minimal",
  "hero": {
    "title": "HTTP",
    "subtitle": "REQUEST / RESPONSE",
    "symbol": "code",
    "cards": ["CLIENT", "SERVER"]
  }
}
```

After content changes:

```sh
npm run prepare:sample -- --input samples/redis.json --output public/redis.prepared.json --config config/video.json --reuse-audio
npm run configure
```

`--reuse-audio` requires an existing prepared file; it reuses audio only when scene ID and narration match. Without that flag, generate all speech. New audio filenames include a narration hash so changed narration does not overwrite another version. This still uses local macOS mock speech.

## Extension boundary

Configuration selects implemented templates; it does not execute JavaScript or invent new animation components. New visual behaviors or new scene types require one-time component/schema/registry work. Fixed geometry and animation algorithms remain in reusable components. There is no visual template editor/dashboard yet, and the quiz/comparison/features schemas are documented in [TEMPLATES.md](TEMPLATES.md). Routine branding, visibility, text, diagram content and supported variant changes require only JSON.

Visual branding does not rewrite narration: if the script speaks an old channel name, edit that narration and prepare speech again. The alternate-brand sample reuses the same narration intentionally to demonstrate presentation-only changes; its spoken CTA still uses the original channel name.
## Diagram motion style

Set `motion.diagramStyle` to `focus` for the new progressive motion or `classic` for the original diagram renderer. `motion.enabled: false` disables movement. Existing row/triangle layout settings remain supported. Optional edge `cue` phrases must match narration in order; details in [PRODUCTION_MOTION.md](PRODUCTION_MOTION.md).

