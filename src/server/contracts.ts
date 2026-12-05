import { SelectionSchema } from "../domain/brands";
import {
  SpeechOptionsSchema,
  ModelIdSchema,
} from "../domain/provider-settings";
import { z } from "zod";
import { GenerationRequestSchema } from "../generation/contracts";
import { VideoConfigSchema } from "../domain/config";
export const JobRequestSchema = z.strictObject({
  generation: GenerationRequestSchema,
  storyboardProvider: z.enum(["mock", "openai"]).default("mock"),
  speechProvider: z.enum(["mock", "elevenlabs"]).default("mock"),
  config: VideoConfigSchema.optional(),
  openaiAccountId: z.string().uuid().optional(),
  elevenlabsAccountId: z.string().uuid().optional(),
  music: z
    .strictObject({
      assetId: z.string().uuid(),
      volume: z.number().min(0.01).max(0.5).default(0.12),
      ducking: z.boolean().default(true),
    })
    .optional(),
  brandId: z.string().uuid().optional(),
  youtubeChannelId: z.string().uuid().optional(),
  selection: SelectionSchema.optional(),
  speechOptions: SpeechOptionsSchema.optional(),
  openaiModel: ModelIdSchema.optional(),
  reviewScript: z.boolean().default(false),
});
export type JobRequest = z.infer<typeof JobRequestSchema>;
export const JobId = z.string().uuid();
export const IdempotencyKey = z.string().regex(/^[a-zA-Z0-9_-]{8,128}$/);
export const ApprovalSchema = z.strictObject({
  previewSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
