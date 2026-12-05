import type { Storyboard, Scene } from "./storyboard";

export function fitContent(availableHeight: number, contentHeight: number) {
  if (
    !Number.isFinite(availableHeight) ||
    !Number.isFinite(contentHeight) ||
    availableHeight <= 0 ||
    contentHeight <= 0
  )
    throw new Error("Cannot measure template layout");
  const scale = Math.min(1, availableHeight / contentHeight);
  if (scale < 0.8)
    throw new Error(
      "Template content exceeds readable layout bounds; shorten the text or use fewer items.",
    );
  return scale;
}

/**
 * Deterministic pre-flight height estimate for FittedContent templates
 * (quiz, comparison, features) so excessive text fails before spawning
 * a headless browser render.
 */
export function estimateFittedHeight(
  scene: Scene,
  format: "short" | "landscape",
): number {
  const width = format === "short" ? 940 : 900;
  if (scene.type === "quiz") {
    const qLines = Math.max(1, Math.ceil(scene.question.length / (width / 24)));
    const optHeight = scene.options.reduce((sum, opt, idx) => {
      const lines = Math.max(1, Math.ceil(opt.length / ((width - 136) / 21)));
      return sum + 32 + lines * 36.4 + (idx > 0 ? 12 : 0);
    }, 0);
    const expLines = Math.max(
      1,
      Math.ceil(scene.explanation.length / ((width - 40) / 19)),
    );
    return (
      90 +
      qLines * 42.5 +
      24 +
      optHeight +
      20 +
      Math.max(104, 40 + expLines * 36.5)
    );
  }
  if (scene.type === "comparison") {
    const colWidth = (width - 68) / 2;
    const rowsHeight = scene.rows.reduce((sum, r) => {
      const lines = Math.max(
        Math.ceil(r.left.length / (colWidth / 16)),
        Math.ceil(r.right.length / (colWidth / 16)),
        1,
      );
      return sum + 78 + lines * 36 + 14;
    }, 0);
    const noteLines = scene.note
      ? Math.ceil(scene.note.length / (width / 13)) * 31 + 20
      : 0;
    return 98 + rowsHeight + noteLines;
  }
  if (scene.type === "features") {
    const textWidth = width - 144;
    return scene.items.reduce((sum, item, idx) => {
      const featLines = Math.max(1, Math.ceil(item.feature.length / (textWidth / 19)));
      const benLines = Math.max(1, Math.ceil(item.benefit.length / (textWidth / 16)));
      return sum + 56 + featLines * 40 + 12 + benLines * 39 + (idx > 0 ? 22 : 0);
    }, 0);
  }
  return 0;
}

export function validateLayoutBounds(
  storyboard: Storyboard,
  format: "short" | "landscape",
  contentScale = 1,
) {
  const available = (format === "short" ? 820 : 750) * contentScale;
  for (const scene of storyboard.scenes) {
    const estimated = estimateFittedHeight(scene, format);
    if (estimated > 0) {
      const maxAllowed = available / 0.88;
      if (estimated > maxAllowed) {
        throw new Error(
          `Scene "${scene.id}" (${scene.type}) exceeds readable layout bounds; shorten text or reduce items.`,
        );
      }
    }
  }
}
