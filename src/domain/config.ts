import { z } from "zod";
const color = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a six-digit hex color");
const label = z.string().max(48);
export const AssetPath = z
  .string()
  .regex(
    /^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|svg)$/,
    "Use a local public asset path; URLs and traversal are not allowed",
  );
export const VideoConfigSchema = z
  .strictObject({
    brand: z
      .strictObject({
        channelName: z.string().min(1).max(48).optional(),
        logo: AssetPath.optional(),
        logoText: z.string().max(6).default("</>"),
        headerLabel: label.default(""),
        sectionLabel: label.default(""),
        fontFamily: z
          .enum([
            "Arial",
            "Verdana",
            "Georgia",
            "Trebuchet MS",
            "Noto Sans",
            "DejaVu Sans",
          ])
          .default("Noto Sans"),
      })
      .prefault({}),
    theme: z
      .strictObject({
        accent: color.default("#a2ff70"),
        secondary: color.default("#72e5ee"),
        background: color.default("#080e17"),
        surface: color.default("#14202d"),
        surfaceRaised: color.default("#1a2634"),
        text: color.default("#ffffff"),
        muted: color.default("#9cb0c3"),
        border: color.default("#354356"),
        onAccent: color.default("#102014"),
        glow: color.default("#18383b"),
        keyword: color.default("#c4a4ff"),
        number: color.default("#ffcd7e"),
      })
      .prefault({}),
    layout: z
      .strictObject({
        showLogo: z.boolean().default(true),
        showChannelName: z.boolean().default(true),
        showHeaderLabel: z.boolean().default(true),
        showSectionLabel: z.boolean().default(true),
        showSceneNumber: z.boolean().default(true),
        showBottomProgress: z.boolean().default(false),
        showTitleUnderline: z.boolean().default(true),
        titleScale: z.number().min(0.8).max(1.1).default(1),
        contentScale: z.number().min(0.8).max(1).default(1),
        background: z.enum(["solid", "glow", "dots"]).default("dots"),
      })
      .prefault({}),
    captions: z
      .strictObject({
        enabled: z.boolean().default(true),
        wordsPerGroup: z.number().int().min(1).max(5).default(4),
        style: z.enum(["boxed", "plain"]).default("boxed"),
        fontSize: z.number().min(28).max(46).default(42),
        highlightActiveWord: z.boolean().default(true),
      })
      .prefault({}),
    motion: z
      .strictObject({
        enabled: z.boolean().default(true),
        diagramStyle: z.enum(["focus", "classic"]).default("focus"),
        transition: z.enum(["slide", "fade", "none"]).default("slide"),
        scenePaddingFrames: z.number().int().min(4).max(30).default(12),
      })
      .prefault({}),
    templates: z
      .strictObject({
        hero: z.enum(["orbit", "minimal"]).default("orbit"),
        diagram: z.enum(["triangle", "row"]).default("triangle"),
        code: z.enum(["editor", "minimal"]).default("editor"),
        text: z.enum(["cards", "list", "pipeline"]).default("cards"),
        quiz: z.enum(["cards", "compact"]).default("cards"),
        comparison: z.enum(["table", "cards", "spotlight"]).default("table"),
        features: z.enum(["cards", "list"]).default("cards"),
      })
      .prefault({}),
    labels: z
      .strictObject({
        step: label.default("STEP"),
        quizThink: label.default("THINK ABOUT IT"),
        quizAnswer: label.default("ANSWER"),
        quizReady: label.default("LISTEN TO THE QUESTION"),
      })
      .prefault({}),
  })
  .prefault({});
export type VideoConfig = z.infer<typeof VideoConfigSchema>;
export const defaultConfig = VideoConfigSchema.parse({});
