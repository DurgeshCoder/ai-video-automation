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
export function diagramTiming(
  scene: Extract<Scene, { type: "diagram" }>,
  audioSeconds: number,
  words?: RenderData["tracks"][number]["words"],
  timing?: "estimated" | "aligned",
) {
  const fallback = (reason: string) => ({
    source: "estimated" as const,
    reason,
    steps: scene.edges.map((_, i) => ({
      start: (i * audioSeconds) / scene.edges.length,
      end: ((i + 1) * audioSeconds) / scene.edges.length,
    })),
  });
  if (!scene.edges.every((e) => e.cue))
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
  for (const edge of scene.edges) {
    const index = cueIndex(tokens, edge.cue!, cursor);
    if (index < 0) return fallback("Cue not found in aligned words");
    const start = starts[index];
    if (
      start >= audioSeconds ||
      (anchors.length && start - anchors.at(-1)! < 1 / 30)
    )
      return fallback("Cue timestamps are not distinct");
    anchors.push(start);
    cursor = index + cueTokens(edge.cue!).length;
  }
  return {
    source: "aligned" as const,
    reason: "Exact ordered narration cues",
    steps: anchors.map((start, i) => ({
      start,
      end: anchors[i + 1] ?? audioSeconds,
    })),
  };
}
