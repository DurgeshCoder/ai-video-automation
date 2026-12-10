import { type RenderData, timeline, quizTiming } from "./storyboard";
import { infographicTiming } from "./infographics";
export function reviewFrames(data: RenderData) {
  return timeline(data).flatMap((entry, i) => {
    const frames = [
      {
        label: `scene-${i + 1}`,
        frame: entry.from + Math.min(60, entry.durationInFrames - 1),
      },
    ];
    const scene = entry.scene;
    const cues =
      scene.type === "text"
        ? scene.pointCues
        : scene.type === "comparison"
          ? scene.rowCues
          : undefined;
    if (cues?.length) {
      const plan = infographicTiming(
        cues.length,
        cues,
        entry.track.durationSeconds,
        entry.track.words,
        entry.track.timing,
      );
      plan.steps.forEach((step, j) =>
        frames.push({
          label: `scene-${i + 1}-step-${j + 1}`,
          frame:
            entry.from +
            Math.min(
              entry.durationInFrames - 1,
              Math.round(
                (step.start + Math.min(0.5, (step.end - step.start) / 2)) * 30,
              ),
            ),
        }),
      );
    }
    if (entry.scene.type === "quiz") {
      const timing = quizTiming(entry.scene, entry.track.durationSeconds);
      frames.push(
        {
          label: `scene-${i + 1}-countdown`,
          frame: entry.from + timing.countdownStart + 15,
        },
        {
          label: `scene-${i + 1}-answer`,
          frame: entry.from + timing.revealStart + 15,
        },
      );
    }
    return frames;
  });
}
