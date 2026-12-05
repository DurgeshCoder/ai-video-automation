import { z } from "zod";
import { VideoConfigSchema, AssetPath } from "./config";
import { cueTokens, cueIndex } from "./motion-timing";
const text = z.string().trim().min(1).max(90);
const base = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: text,
  narration: z.string().min(1).max(600),
  sectionLabel: z.string().max(48).optional(),
  highlightWords: z.array(z.string().max(24)).max(10).default([]),
};
const node = z.object({
  id: text,
  label: z.string().min(1).max(22),
  subtitle: z.string().max(24).default(""),
  icon: z.string().max(4).default("•"),
});
const hero = z
  .object({
    title: z.string().min(1).max(24),
    subtitle: z.string().max(40).default(""),
    symbol: z.enum(["stack", "code", "image"]).default("stack"),
    image: AssetPath.optional(),
    cards: z.array(z.string().max(18)).max(3).default([]),
  })
  .refine(
    (h) => h.symbol !== "image" || !!h.image,
    "Image hero requires an image path",
  );
const edge = z.object({
  from: text,
  to: text,
  label: text,
  cue: z.string().trim().min(1).max(100).optional(),
});
export const SceneSchema = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("title"),
    subtitle: text,
    hero: hero.optional(),
    variant: z.enum(["orbit", "minimal"]).optional(),
  }),
  z.object({
    ...base,
    type: z.literal("text"),
    points: z.array(text).min(1).max(4),
    variant: z.enum(["cards", "list"]).optional(),
    timer: z
      .object({
        seconds: z.number().int().min(1).max(3600),
        label: z.string().max(32),
        note: z.string().min(1).max(48),
        unit: z.string().max(6).default("s"),
      })
      .optional(),
  }),
  z.object({
    ...base,
    type: z.literal("diagram"),
    packetLabel: z.string().max(20).default(""),
    variant: z.enum(["triangle", "row"]).optional(),
    nodes: z.array(node).min(2).max(3),
    edges: z.array(edge).min(1).max(4),
  }),
  z.object({
    ...base,
    type: z.literal("code"),
    code: z
      .string()
      .min(1)
      .max(450)
      .refine(
        (s) =>
          s.split("\n").length <= 9 &&
          s.split("\n").every((l) => l.length <= 46),
        "Maximum 9 lines, 46 characters per line",
      ),
    note: text,
    filename: z.string().min(1).max(36).default("example.ts"),
    variant: z.enum(["editor", "minimal"]).optional(),
  }),
  z
    .object({
      ...base,
      type: z.literal("quiz"),
      question: z.string().trim().min(1).max(96),
      options: z.array(z.string().trim().min(1).max(48)).min(2).max(4),
      answerIndex: z.number().int().min(0),
      explanation: z.string().trim().min(1).max(120),
      countdownSeconds: z.number().int().min(2).max(15).default(5),
      revealSeconds: z.number().int().min(3).max(12).default(5),
      variant: z.enum(["cards", "compact"]).optional(),
    })
    .superRefine((s, c) => {
      if (s.answerIndex >= s.options.length)
        c.addIssue({
          code: "custom",
          path: ["answerIndex"],
          message: "Answer must reference an option",
        });
      if (
        new Set(s.options.map((o) => o.toLowerCase())).size !== s.options.length
      )
        c.addIssue({
          code: "custom",
          path: ["options"],
          message: "Quiz options must be unique",
        });
    }),
  z
    .object({
      ...base,
      type: z.literal("comparison"),
      columns: z.tuple([z.string().min(1).max(20), z.string().min(1).max(20)]),
      rows: z
        .array(
          z.object({
            criterion: z.string().min(1).max(26),
            left: z.string().min(1).max(48),
            right: z.string().min(1).max(48),
          }),
        )
        .min(1)
        .max(3),
      note: z.string().max(96).default(""),
      variant: z.enum(["table", "cards"]).optional(),
    })
    .refine(
      (s) => s.columns[0].toLowerCase() !== s.columns[1].toLowerCase(),
      "Comparison columns must be distinct",
    ),
  z.object({
    ...base,
    type: z.literal("features"),
    items: z
      .array(
        z.object({
          icon: z.string().max(4).default("+"),
          feature: z.string().min(1).max(36),
          benefit: z.string().min(1).max(80),
        }),
      )
      .min(1)
      .max(3),
    variant: z.enum(["cards", "list"]).optional(),
  }),
  z.object({
    ...base,
    type: z.literal("outro"),
    subtitle: text,
    hero: hero.optional(),
    variant: z.enum(["orbit", "minimal"]).optional(),
  }),
]);
export const StoryboardSchema = z
  .object({
    version: z.literal(1),
    topic: text,
    channel: text,
    scenes: z.array(SceneSchema).min(1).max(20),
  })
  .superRefine((s, ctx) => {
    if (new Set(s.scenes.map((x) => x.id)).size !== s.scenes.length)
      ctx.addIssue({ code: "custom", message: "Scene IDs must be unique" });
    s.scenes.forEach((scene, i) => {
      if (scene.type === "diagram") {
        if (scene.edges.some((e) => e.cue)) {
          const tokens = cueTokens(scene.narration);
          let cursor = 0;
          for (const [j, edge] of scene.edges.entries()) {
            const index = edge.cue ? cueIndex(tokens, edge.cue, cursor) : -1;
            if (index < 0)
              ctx.addIssue({
                code: "custom",
                path: ["scenes", i, "edges", j, "cue"],
                message: "All diagram cues must occur in narration order",
              });
            else cursor = index + cueTokens(edge.cue!).length;
          }
        }
        const ids = new Set(scene.nodes.map((n) => n.id));
        if (
          ids.size !== scene.nodes.length ||
          scene.edges.some(
            (e) => !ids.has(e.from) || !ids.has(e.to) || e.from === e.to,
          )
        )
          ctx.addIssue({
            code: "custom",
            path: ["scenes", i],
            message: "Invalid diagram references or duplicate nodes",
          });
      }
    });
  });
export type Storyboard = z.infer<typeof StoryboardSchema>;
export type Scene = z.infer<typeof SceneSchema>;
export const FPS = 30;
export const dimensions = {
  short: { width: 1080, height: 1920 },
  landscape: { width: 1920, height: 1080 },
} as const;
export const WordSchema = z.object({
  text: z.string().min(1),
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
});
export const TrackSchema = z
  .object({
    sceneId: z.string(),
    audio: z.string().regex(/^audio\/[a-z0-9-]+\.wav$/),
    durationSeconds: z.number().positive().max(120),
    provider: z.enum(["local-mock", "elevenlabs"]),
    timing: z.enum(["estimated", "aligned"]),
    words: z.array(WordSchema).optional(),
    cacheKey: z.string().optional(),
  })
  .superRefine((t, c) => {
    if (
      (t.provider === "elevenlabs") !== (t.timing === "aligned") ||
      (t.timing === "aligned" && !t.words?.length)
    )
      c.addIssue({
        code: "custom",
        message: "Aligned speech requires words and ElevenLabs provider",
      });
    t.words?.forEach((w, i) => {
      if (
        w.end < w.start ||
        w.end > t.durationSeconds + 0.05 ||
        (i > 0 && w.start < t.words![i - 1].end)
      )
        c.addIssue({ code: "custom", message: "Invalid word timing" });
    });
  });
export const RenderDataSchema = z
  .object({
    storyboard: StoryboardSchema,
    tracks: z.array(TrackSchema),
    config: VideoConfigSchema,
  })
  .superRefine((d, c) => {
    if (
      d.tracks.length !== d.storyboard.scenes.length ||
      d.tracks.some((t, i) => t.sceneId !== d.storyboard.scenes[i]?.id)
    )
      c.addIssue({
        code: "custom",
        message: "Exactly one ordered audio track is required for each scene",
      });
  });
export type RenderData = z.infer<typeof RenderDataSchema>;
export function quizTiming(
  scene: Extract<Scene, { type: "quiz" }>,
  audioSeconds: number,
) {
  const countdownStart = Math.ceil(audioSeconds * FPS) + 15;
  const revealStart = countdownStart + scene.countdownSeconds * FPS;
  return {
    countdownStart,
    revealStart,
    durationInFrames: revealStart + scene.revealSeconds * FPS + 24,
  };
}
export function quizState(
  scene: Extract<Scene, { type: "quiz" }>,
  audioSeconds: number,
  frame: number,
) {
  const timing = quizTiming(scene, audioSeconds);
  return {
    phase:
      frame < timing.countdownStart
        ? "question"
        : frame < timing.revealStart
          ? "countdown"
          : "answer",
    remaining: Math.max(
      0,
      Math.min(
        scene.countdownSeconds,
        Math.ceil((timing.revealStart - frame) / FPS),
      ),
    ),
    ...timing,
  };
}
export function sceneDuration(scene: Scene, audioSeconds: number) {
  return scene.type === "quiz"
    ? quizTiming(scene, audioSeconds).durationInFrames
    : Math.ceil(audioSeconds * FPS) + 24;
}
export function timeline(data: RenderData) {
  let cursor = 0;
  return data.storyboard.scenes.map((scene, i) => {
    const track = data.tracks[i];
    const durationInFrames = sceneDuration(scene, track.durationSeconds);
    const entry = { scene, track, from: cursor, durationInFrames };
    cursor += durationInFrames;
    return entry;
  });
}
export function totalFrames(data: RenderData) {
  return timeline(data).reduce((n, s) => n + s.durationInFrames, 0);
}
