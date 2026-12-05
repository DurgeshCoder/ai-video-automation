import { z } from "zod";
import { createHash } from "node:crypto";
import { stableJson } from "../contracts";
export const MetadataSchema = z
  .strictObject({
    title: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine((s) => !/[<>]/.test(s)),
    description: z
      .string()
      .max(5000)
      .refine((s) => !/[<>]/.test(s)),
    tags: z
      .array(z.string().trim().min(1).max(50))
      .max(30)
      .refine(
        (tags) =>
          tags.reduce(
            (n, t) => n + t.length + (t.includes(" ") ? 2 : 0) + 1,
            0,
          ) <= 500,
      ),
    privacy: z.enum(["private", "unlisted", "public"]).default("private"),
    publishAt: z.string().datetime().nullable().default(null),
    madeForKids: z.boolean(),
    containsSyntheticMedia: z.boolean(),
  })
  .refine(
    (v) => !v.publishAt || v.privacy === "private",
    "Scheduled uploads must be private",
  );
export type PublicationMetadata = z.infer<typeof MetadataSchema>;
export function approvalHash(
  jobId: string,
  artifactHash: string,
  channelId: string,
  metadata: PublicationMetadata,
) {
  return createHash("sha256")
    .update(stableJson({ jobId, artifactHash, channelId, metadata }))
    .digest("hex");
}
export function youtubeMetadata(metadata: PublicationMetadata) {
  return {
    snippet: {
      title: metadata.title,
      description: metadata.description,
      tags: metadata.tags,
      categoryId: "27",
    },
    status: {
      privacyStatus: metadata.privacy,
      selfDeclaredMadeForKids: metadata.madeForKids,
      containsSyntheticMedia: metadata.containsSyntheticMedia,
      ...(metadata.publishAt ? { publishAt: metadata.publishAt } : {}),
    },
  };
}
