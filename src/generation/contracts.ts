import { z } from "zod";
import { StoryboardSchema, type Storyboard } from "../domain/storyboard";
export const GenerationRequestSchema = z
  .strictObject({
    topic: z.string().trim().min(3).max(90),
    channel: z
      .string()
      .trim()
      .min(1)
      .max(48)
      .default("Learn Code With Durgesh"),
    format: z.enum(["short", "landscape"]).default("short"),
    targetSeconds: z.number().int().min(15).max(600).default(60),
    maxScenes: z.number().int().min(3).max(12).default(8),
    sourceNotes: z.string().max(6000).default(""),
  })
  .refine(
    (r) => r.format !== "short" || r.targetSeconds <= 180,
    "Short target duration must be at most 180 seconds",
  );
export type GenerationRequest = z.infer<typeof GenerationRequestSchema>;
export const SeoSchema = z
  .strictObject({
    title: z.string().min(1).max(100),
    description: z.string().min(1).max(5000),
    tags: z.array(z.string().min(1).max(50)).min(1).max(15),
  })
  .refine(
    (s) => s.tags.join(",").length <= 500,
    "Combined tags must fit 500 characters",
  );
export const DraftSchema = z.strictObject({
  storyboard: StoryboardSchema,
  seo: SeoSchema,
  reviewNotes: z.array(z.string().min(1).max(300)).max(10),
});
export type Draft = z.infer<typeof DraftSchema>;
export type ProviderResult = {
  draft: unknown;
  model: string;
  responseId?: string;
  usage?: { inputTokens: number; outputTokens: number };
};
export interface StoryboardProvider {
  readonly name: "mock" | "openai";
  generate(request: GenerationRequest): Promise<ProviderResult>;
  repair?(
    request: GenerationRequest,
    invalidDraft: unknown,
    validationError: string,
  ): Promise<ProviderResult>;
}
export class GenerationError extends Error {
  constructor(
    public code: string,
    message: string,
    public retryable = false,
    public retryAfterMs = 0,
    public details?: string,
  ) {
    super(message);
    this.name = "GenerationError";
  }
}
export function validateDraft(raw: unknown, request: GenerationRequest): Draft {
  const parsed = DraftSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 6)
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");
    throw new GenerationError(
      "invalid_content",
      "Generated content failed schema or semantic validation.",
      false,
      0,
      details,
    );
  }
  const result = parsed.data;
  if (
    result.storyboard.topic !== request.topic ||
    result.storyboard.channel !== request.channel ||
    result.storyboard.scenes.length > request.maxScenes
  )
    throw new GenerationError(
      "request_mismatch",
      "Generated topic, channel or scene count does not match the request.",
      false,
      0,
      `Expected topic="${request.topic}", channel="${request.channel}", maxScenes<=${request.maxScenes}.`,
    );
  return result;
}
export function estimateSeconds(storyboard: Storyboard) {
  return Math.ceil(
    storyboard.scenes.reduce(
      (total, s) =>
        total +
        s.narration.trim().split(/\s+/).length / 2.6 +
        0.4 +
        (s.type === "quiz" ? s.countdownSeconds + s.revealSeconds + 0.5 : 0),
      0,
    ),
  );
}
