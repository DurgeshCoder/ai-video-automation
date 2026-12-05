import type { Scene, RenderData } from "./storyboard";

export const cueTokens = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .split(/\s+/u)
    .map((w) => w.replace(/[^\p{L}\p{N}\p{M}]/gu, ""))
    .filter(Boolean);

export function cueIndex(words: string[], cue: string, after = 0) {
  const tokens = cueTokens(cue);
  if (!tokens.length) return -1;
  for (let i = after; i <= words.length - tokens.length; i++)
    if (tokens.every((t, j) => words[i + j] === t)) return i;
  return -1;
}

/**
 * Fallback ordered subsequence match for cases where TTS alignment splits or
 * normalizes a word differently from the authored cue. Requires at least 75%
 * of cue tokens (minimum 2 when cue has 2+ tokens) inside a tight window.
 */
function fuzzyCueMatch(words: string[], cue: string, after = 0) {
  const tokens = cueTokens(cue);
  if (tokens.length < 2) return null;
  const minMatches = Math.max(2, Math.ceil(tokens.length * 0.75));
  const maxSpan = tokens.length + 3;
  for (let i = after; i < words.length; i++) {
    if (words[i] !== tokens[0]) continue;
    let wi = i + 1;
    let ti = 1;
    let matched = 1;
    while (ti < tokens.length && wi < words.length && wi - i <= maxSpan) {
      if (words[wi] === tokens[ti]) {
        matched++;
        wi++;
        ti++;
      } else {
        // Allow skipping one extra aligned word or one missing cue token
        const nextWordMatch =
          wi + 1 < words.length &&
          wi + 1 - i <= maxSpan &&
          words[wi + 1] === tokens[ti];
        if (nextWordMatch) wi++;
        else ti++;
      }
    }
    if (matched >= minMatches) return { startIndex: i, nextCursor: wi };
  }
  return null;
}

export type CueStep = { start: number; end: number };
export type CueTimingResult = {
  source: "aligned" | "estimated";
  reason: string;
  steps: CueStep[];
};

export function resolveOrderedCueTiming(
  cues: (string | undefined)[],
  audioSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
): CueTimingResult {
  const fallback = (reason: string): CueTimingResult => ({
    source: "estimated",
    reason,
    steps: cues.map((_, i) => ({
      start: (i * audioSeconds) / Math.max(1, cues.length),
      end: ((i + 1) * audioSeconds) / Math.max(1, cues.length),
    })),
  });
  if (!cues.length || !cues.every((c): c is string => !!c))
    return fallback("No complete narration cues");
  if (timing !== "aligned" || !words?.length)
    return fallback("No aligned word timestamps");

  const tokens: string[] = [];
  const starts: number[] = [];
  for (const word of words)
    for (const token of cueTokens(word.text)) {
      tokens.push(token);
      starts.push(word.start);
    }

  const anchors: number[] = [];
  let cursor = 0;
  let usedFuzzy = false;
  for (const cue of cues) {
    const exact = cueIndex(tokens, cue, cursor);
    let startIndex = exact;
    let nextCursor = exact >= 0 ? exact + cueTokens(cue).length : cursor;
    if (exact < 0) {
      const fuzzy = fuzzyCueMatch(tokens, cue, cursor);
      if (!fuzzy) return fallback("Cue not found in aligned words");
      startIndex = fuzzy.startIndex;
      nextCursor = fuzzy.nextCursor;
      usedFuzzy = true;
    }
    const start = starts[startIndex];
    if (
      start >= audioSeconds ||
      (anchors.length && start - anchors.at(-1)! < 1 / 30)
    )
      return fallback("Cue timestamps are not distinct");
    anchors.push(start);
    cursor = nextCursor;
  }

  return {
    source: "aligned",
    reason: usedFuzzy
      ? "Fuzzy ordered narration cues"
      : "Exact ordered narration cues",
    steps: anchors.map((start, i) => ({
      start,
      end: anchors[i + 1] ?? audioSeconds,
    })),
  };
}

export function diagramTiming(
  scene: Extract<Scene, { type: "diagram" }>,
  audioSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
) {
  return resolveOrderedCueTiming(
    scene.edges.map((e) => e.cue),
    audioSeconds,
    words,
    timing,
  );
}

export function textPointsTiming(
  scene: Extract<Scene, { type: "text" }>,
  audioSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
) {
  return resolveOrderedCueTiming(
    scene.pointCues ?? [],
    audioSeconds,
    words,
    timing,
  );
}

export function featuresTiming(
  scene: Extract<Scene, { type: "features" }>,
  audioSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
) {
  return resolveOrderedCueTiming(
    scene.items.map((item) => item.cue),
    audioSeconds,
    words,
    timing,
  );
}

/**
 * Computes which 0-based code line should be highlighted at a given scene time.
 * Uses ordered narration cues when aligned timestamps match, falling back to
 * uniform progression across the scene audio duration.
 */
export function activeCodeLine(
  scene: Extract<Scene, { type: "code" }>,
  lineCount: number,
  timeSeconds: number,
  durationSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
): number {
  if (lineCount <= 1) return 0;
  if (scene.lineCues?.length) {
    const resolved = resolveOrderedCueTiming(
      scene.lineCues.map((entry) => entry.cue),
      durationSeconds,
      words,
      timing,
    );
    if (resolved.source === "aligned") {
      const idx = resolved.steps.findIndex(
        (step) => timeSeconds >= step.start && timeSeconds < step.end,
      );
      if (idx >= 0) return Math.min(lineCount - 1, scene.lineCues[idx].line - 1);
      if (timeSeconds < resolved.steps[0].start)
        return Math.min(lineCount - 1, scene.lineCues[0].line - 1);
      return Math.min(
        lineCount - 1,
        scene.lineCues[scene.lineCues.length - 1].line - 1,
      );
    }
  }
  return Math.min(
    lineCount - 1,
    Math.max(0, Math.floor((timeSeconds / Math.max(0.01, durationSeconds)) * lineCount)),
  );
}
