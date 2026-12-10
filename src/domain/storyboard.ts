import { z } from "zod";
import { VideoConfigSchema, AssetPath } from "./config";
import { captionDisplayWords, spokenTokens } from "./captions";
import { cueTokens, cueIndex } from "./motion-timing";

const text = z.string().trim().min(1).max(90);
const cueField = z.string().trim().min(1).max(100);
const base = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: text,
  narration: z.string().min(1).max(600),
  captionWords: z
    .array(
      z
        .string()
        .min(1)
        .max(40)
        .regex(/^[^\s\p{Script=Devanagari}]+$/u),
    )
    .min(1)
    .max(200)
    .optional(),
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
    symbol: z
      .enum(["stack", "code", "image", "document", "network", "tokens"])
      .default("stack"),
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
  cue: cueField.optional(),
});
const lineCue = z.object({
  line: z.number().int().min(1).max(9),
  cue: cueField,
});

function validateOrderedCues(
  narration: string,
  cues: (string | undefined)[],
  pathFor: (index: number) => (string | number)[],
  message: string,
  ctx: z.RefinementCtx,
) {
  if (!cues.some(Boolean)) return;
  const tokens = cueTokens(narration);
  let cursor = 0;
  for (const [j, cue] of cues.entries()) {
    const index = cue ? cueIndex(tokens, cue, cursor) : -1;
    if (index < 0)
      ctx.addIssue({
        code: "custom",
        path: pathFor(j),
        message,
      });
    else cursor = index + cueTokens(cue!).length;
  }
}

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
    pointCues: z.array(cueField).min(1).max(4).optional(),
    variant: z.enum(["cards", "list", "pipeline"]).optional(),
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
    lineCues: z.array(lineCue).min(1).max(9).optional(),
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
      rowCues: z.array(cueField).min(1).max(3).optional(),
      variant: z.enum(["table", "cards", "spotlight"]).optional(),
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
          cue: cueField.optional(),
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
      if (
        scene.captionWords &&
        scene.captionWords.length !== spokenTokens(scene.narration).length
      )
        ctx.addIssue({
          code: "custom",
          path: ["scenes", i, "captionWords"],
          message: "Caption tokens must match narration word count",
        });
      if (scene.type === "diagram") {
        validateOrderedCues(
          scene.narration,
          scene.edges.map((e) => e.cue),
          (j) => ["scenes", i, "edges", j, "cue"],
          "All diagram cues must occur in narration order",
          ctx,
        );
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
      if (scene.type === "text" && scene.pointCues) {
        if (scene.pointCues.length !== scene.points.length)
          ctx.addIssue({
            code: "custom",
            path: ["scenes", i, "pointCues"],
            message: "pointCues must match the number of points",
          });
        else
          validateOrderedCues(
            scene.narration,
            scene.pointCues,
            (j) => ["scenes", i, "pointCues", j],
            "All text point cues must occur in narration order",
            ctx,
          );
      }
      if (scene.type === "comparison" && scene.rowCues) {
        if (scene.rowCues.length !== scene.rows.length)
          ctx.addIssue({
            code: "custom",
            path: ["scenes", i, "rowCues"],
            message: "rowCues must match rows",
          });
        validateOrderedCues(
          scene.narration,
          scene.rowCues,
          (j) => ["scenes", i, "rowCues", j],
          "Comparison cues must occur in narration order",
          ctx,
        );
      }
      if (scene.type === "code" && scene.lineCues) {
        const lineCount = scene.code.split("\n").length;
        scene.lineCues.forEach((lc, j) => {
          if (lc.line > lineCount)
            ctx.addIssue({
              code: "custom",
              path: ["scenes", i, "lineCues", j, "line"],
              message: "lineCue references a line beyond the code block",
            });
        });
        validateOrderedCues(
          scene.narration,
          scene.lineCues.map((lc) => lc.cue),
          (j) => ["scenes", i, "lineCues", j, "cue"],
          "All code line cues must occur in narration order",
          ctx,
        );
      }
      if (scene.type === "features") {
        validateOrderedCues(
          scene.narration,
          scene.items.map((item) => item.cue),
          (j) => ["scenes", i, "items", j, "cue"],
          "All feature cues must occur in narration order",
          ctx,
        );
      }
    });
  });

export type Storyboard = z.infer<typeof StoryboardSchema>;
export type Scene = z.infer<typeof SceneSchema>;
export const FPS = 30;
export const DEFAULT_SCENE_PADDING_FRAMES = 12;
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
    d.storyboard.scenes.forEach((scene, i) => {
      if (!scene.captionWords || !d.tracks[i]) return;
      try {
        captionDisplayWords(
          scene.narration,
          scene.captionWords,
          d.tracks[i].words,
        );
      } catch {
        c.addIssue({
          code: "custom",
          path: ["tracks", i, "words"],
          message: "Display captions do not match narration/alignment",
        });
      }
    });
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
  paddingFrames = DEFAULT_SCENE_PADDING_FRAMES,
) {
  const countdownStart = Math.ceil(audioSeconds * FPS) + 15;
  const revealStart = countdownStart + scene.countdownSeconds * FPS;
  return {
    countdownStart,
    revealStart,
    durationInFrames: revealStart + scene.revealSeconds * FPS + paddingFrames,
  };
}
export function quizState(
  scene: Extract<Scene, { type: "quiz" }>,
  audioSeconds: number,
  frame: number,
  paddingFrames = DEFAULT_SCENE_PADDING_FRAMES,
) {
  const timing = quizTiming(scene, audioSeconds, paddingFrames);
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
export function sceneDuration(
  scene: Scene,
  audioSeconds: number,
  paddingFrames = DEFAULT_SCENE_PADDING_FRAMES,
) {
  return scene.type === "quiz"
    ? quizTiming(scene, audioSeconds, paddingFrames).durationInFrames
    : Math.ceil(audioSeconds * FPS) + paddingFrames;
}
export function timeline(data: RenderData) {
  const padding = data.config.motion.scenePaddingFrames;
  let cursor = 0;
  return data.storyboard.scenes.map((scene, i) => {
    const track = data.tracks[i];
    const durationInFrames = sceneDuration(
      scene,
      track.durationSeconds,
      padding,
    );
    const entry = { scene, track, from: cursor, durationInFrames };
    cursor += durationInFrames;
    return entry;
  });
}
export function totalFrames(data: RenderData) {
  return timeline(data).reduce((n, s) => n + s.durationInFrames, 0);
}
