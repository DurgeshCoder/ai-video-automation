import { z } from "zod";
const identifier = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_.-]+$/);
export const SpeechOptionsSchema = z.strictObject({
  modelId: identifier.optional(),
  voiceId: identifier.optional(),
  stability: z.number().min(0).max(1).optional(),
  similarity: z.number().min(0).max(1).optional(),
  style: z.number().min(0).max(1).optional(),
});
export type SpeechOptions = z.infer<typeof SpeechOptionsSchema>;
export const ModelIdSchema = identifier;
