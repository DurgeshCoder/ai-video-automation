import { resolveOrderedCueTiming, type CueStep } from "./motion-timing";
import type { RenderData } from "./storyboard";

export function infographicTiming(
  count: number,
  cues: string[] | undefined,
  seconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "aligned" | "estimated",
) {
  return resolveOrderedCueTiming(
    Array.from({ length: count }, (_, i) => cues?.[i]),
    seconds,
    words,
    timing,
  );
}

// Hold the last meaningful state in scene padding; never activate before a cue.
export function infographicState(steps: CueStep[], time: number) {
  const index = steps.reduce(
    (last, step, i) => (time >= step.start ? i : last),
    -1,
  );
  const step = steps[index];
  return {
    index,
    progress: step
      ? Math.max(
          0,
          Math.min(
            1,
            (time - step.start) / Math.max(1 / 30, step.end - step.start),
          ),
        )
      : 0,
  };
}
