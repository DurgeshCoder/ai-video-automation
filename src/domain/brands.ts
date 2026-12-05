import { z } from "zod";
import { VideoConfigSchema } from "./config";
export const BrandSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  config: VideoConfigSchema,
  archived: z.boolean().default(false),
});
export const ChannelSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  identifier: z
    .string()
    .trim()
    .regex(/^(UC[a-zA-Z0-9_-]{22}|@[\p{L}\p{N}_.-]{3,30})$/u),
  archived: z.boolean().default(false),
});
export const SelectionSchema = z.strictObject({
  brand: z
    .strictObject({ id: z.string().uuid(), name: z.string().max(80) })
    .optional(),
  channel: z
    .strictObject({
      id: z.string().uuid(),
      name: z.string().max(80),
      identifier: ChannelSchema.shape.identifier,
    })
    .optional(),
});
