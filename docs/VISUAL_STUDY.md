# LangChain / LangGraph visual experiment

The user chose ChatGPT/Codex before trying Claude. This is a developer-authored, JSON-driven Remotion experiment created in this coding session. No Claude call, paid OpenAI call or new speech generation was made. It does not prove autonomous visual generation quality.

The previous LangChain/LangGraph video's saved storyboard incorrectly describes LangGraph as a visualization-only tool. Its original MP4 and narration are preserved, but that narration must not be reused for this corrected explanation.

## Content and motion

- 0–7s: LangChain agent abstractions connect user input, a model and tools. A tool result returns to the agent.
- 7–16s: an illustrative LangGraph workflow reads state, takes a conditional tool branch, loops, checkpoints with persistence configured, then completes.
- 16–20s: LangChain agents sit on LangGraph; LangGraph can also be used independently.

References checked December 5, 2026: [LangChain open-source stack](https://www.langchain.com/oss-overview), [LangGraph reference](https://reference.langchain.com/python/langgraph), [LangGraph overview](https://langchain-ai.github.io/langgraph/concepts/why-langgraph/).

The preview is intentionally silent. Scene steps have explicit seconds, but they are not yet aligned to new narration. A highlighted node/edge, traveling packet, conditional branch and persistent status label show the concept instead of generic entrance animations. No external media or unlicensed logos are used.

## Isolation and reproduction

The production Root, templates, generation prompt and dashboard are unchanged. The separate `src/video/experimental/index.tsx` registers only study compositions. `samples/langchain-visual-study.json` owns copy, graph coordinates, colors and timing. The Zod schema rejects unknown options, broken references, duplicate nodes, overlapping steps and out-of-scene events.

Run with source mounts so the image need not be deployed:

```sh
docker compose run --rm -v "$PWD/src:/app/src" -v "$PWD/scripts:/app/scripts" -v "$PWD/samples:/app/samples" tools node --import tsx scripts/render-visual-study.ts
```

Current output: `output/visual-study-motion-v2/langchain-langgraph-preview.mp4`, saved props, FFprobe result and eleven representative PNGs for each aspect ratio. The accepted first preview remains at `output/visual-study/langchain-langgraph-preview.mp4`. Set `VISUAL_STUDY_OUTPUT_DIR` in the tools container to change the output directory. The script fully renders/decode-checks the portrait MP4 and renders landscape review frames. No live API job or publication is created.

The second motion pass adds first-use node reveals, spring entrances, arrowheads anchored outside nodes, packet trails, active-node pulse rings, a restrained 3.5% graph zoom with smoothly changing focus, and short scene fade/slide transitions. The header and status label remain stationary so motion does not move reading targets. All movement is computed from Remotion frames; no timers, randomness or browser CSS animation is used. These steps still use illustrative timing rather than narration timestamps.

This is a style proof, not a completed integration into all eight production templates. Adoption requires user visual feedback, corrected narration and timestamp alignment, reusable production schema/registry integration and subsequent end-to-end verification.
