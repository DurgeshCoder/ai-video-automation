import { z } from "zod";
// API wire contract: every field is required, optional content is nullable.
// Renderer schemas retain defaults/refinements; never send them directly to the API.
const text = (max: number) => z.string().min(1).max(max);
const base = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: text(70),
  narration: text(600),
  captionWords: z.array(text(40)).min(1).max(200).nullable(),
  sectionLabel: z.string().max(48),
  highlightWords: z.array(text(24)).max(10),
};
const hero = z
  .strictObject({
    title: text(24),
    subtitle: z.string().max(40),
    symbol: z.enum(["stack", "code", "document", "network", "tokens"]),
    cards: z.array(text(18)).max(3),
  })
  .nullable();
const scenes = z.union([
  z.strictObject({
    ...base,
    type: z.literal("title"),
    subtitle: text(90),
    hero,
  }),
  z.strictObject({
    ...base,
    type: z.literal("outro"),
    subtitle: text(90),
    hero,
  }),
  z.strictObject({
    ...base,
    type: z.literal("text"),
    variant: z.enum(["cards", "list", "pipeline"]).nullable(),
    points: z.array(text(90)).min(1).max(4),
    pointCues: z.array(text(100)).min(1).max(4).nullable(),
    timer: z
      .strictObject({
        seconds: z.number().int().min(1).max(3600),
        label: text(32),
        note: text(48),
        unit: text(6),
      })
      .nullable(),
  }),
  z.strictObject({
    ...base,
    type: z.literal("diagram"),
    packetLabel: z.string().max(20),
    nodes: z
      .array(
        z.strictObject({
          id: text(90),
          label: text(22),
          subtitle: z.string().max(24),
          icon: z.string().max(4),
        }),
      )
      .min(2)
      .max(3),
    edges: z
      .array(
        z.strictObject({
          from: text(90),
          to: text(90),
          label: text(90),
          cue: text(100).nullable(),
        }),
      )
      .min(1)
      .max(4),
  }),
  z.strictObject({
    ...base,
    type: z.literal("code"),
    code: text(450),
    lineCues: z
      .array(
        z.strictObject({
          line: z.number().int().min(1).max(9),
          cue: text(100),
        }),
      )
      .min(1)
      .max(9)
      .nullable(),
    note: text(90),
    filename: text(36),
  }),
  z.strictObject({
    ...base,
    type: z.literal("quiz"),
    question: text(96),
    options: z.array(text(48)).min(2).max(4),
    answerIndex: z.number().int().min(0).max(3),
    explanation: text(120),
    countdownSeconds: z.number().int().min(2).max(15),
    revealSeconds: z.number().int().min(3).max(12),
  }),
  z.strictObject({
    ...base,
    type: z.literal("comparison"),
    variant: z.enum(["table", "cards", "spotlight"]).nullable(),
    rowCues: z.array(text(100)).min(1).max(3).nullable(),
    columns: z.array(text(20)).length(2),
    rows: z
      .array(
        z.strictObject({
          criterion: text(26),
          left: text(48),
          right: text(48),
        }),
      )
      .min(1)
      .max(3),
    note: z.string().max(96),
  }),
  z.strictObject({
    ...base,
    type: z.literal("features"),
    items: z
      .array(
        z.strictObject({
          icon: z.string().max(4),
          feature: text(36),
          benefit: text(80),
          cue: text(100).nullable(),
        }),
      )
      .min(1)
      .max(3),
  }),
]);
export const WireDraftSchema = z.strictObject({
  storyboard: z.strictObject({
    version: z.literal(1),
    topic: text(90),
    channel: text(48),
    scenes: z.array(scenes).min(1).max(12),
  }),
  seo: z.strictObject({
    title: text(100),
    description: text(5000),
    tags: z.array(text(50)).min(1).max(15),
  }),
  reviewNotes: z.array(text(300)).max(10),
});
export function fromWire(raw: unknown) {
  const value = WireDraftSchema.parse(raw);
  return {
    ...value,
    storyboard: {
      ...value.storyboard,
      scenes: value.storyboard.scenes.map((s) => ({
        ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== null)),
        ...(s.type === "diagram"
          ? {
              edges: s.edges.map(({ cue, ...edge }) => ({
                ...edge,
                ...(cue ? { cue } : {}),
              })),
            }
          : {}),
        ...(s.type === "features"
          ? {
              items: s.items.map(({ cue, ...item }) => ({
                ...item,
                ...(cue ? { cue } : {}),
              })),
            }
          : {}),
      })),
    },
  };
}
