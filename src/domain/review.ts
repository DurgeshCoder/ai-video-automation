import { type RenderData, timeline, quizTiming } from "./storyboard";
export function reviewFrames(data: RenderData) {
  return timeline(data).flatMap((entry, i) => {
    const frames = [
      {
        label: `scene-${i + 1}`,
        frame: entry.from + Math.min(60, entry.durationInFrames - 1),
      },
    ];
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
