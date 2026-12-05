import { z } from "zod";
import { JobRequestSchema } from "../contracts";
export const SettingsSchema = JobRequestSchema;
export const AutomationSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  topics: z.array(z.string().trim().min(3).max(90)).min(1).max(100),
  intervalMinutes: z.number().int().min(15).max(10080),
  enabled: z.boolean().default(false),
  request: JobRequestSchema,
});
export function isLive(request: z.infer<typeof JobRequestSchema>) {
  return (
    request.storyboardProvider === "openai" ||
    request.speechProvider === "elevenlabs"
  );
}
export const ListQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  status: z
    .enum([
      "queued",
      "running",
      "awaiting_script_approval",
      "awaiting_audio_approval",
      "completed",
      "failed",
    ])
    .optional(),
});
