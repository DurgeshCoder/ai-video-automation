import { readFile, open, stat, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { db } from "../runtime";
import { googleClient, uploadedOffset } from "./youtube-client";
import { seal, unseal } from "./secrets";
import {
  MetadataSchema,
  approvalHash,
  youtubeMetadata,
} from "./publication-contract";
import { storageEnabled, storage, bucket } from "./storage";
export async function publishOne(
  client = googleClient(),
  publicationId?: string,
) {
  if (process.env.ALLOW_YOUTUBE_PUBLISHING !== "true") return;
  const p = await db.publication.findFirst({
    where: {
      status: "queued",
      ...(publicationId ? { id: publicationId } : {}),
    },
    orderBy: { createdAt: "asc" },
  });
  if (!p) return;
  const claimed = await db.publication.updateMany({
    where: { id: p.id, status: "queued" },
    data: { status: "uploading", error: null },
  });
  if (!claimed.count) return;
  let session = p.session ? unseal(p.session, "upload:" + p.id) : undefined,
    initiated = !!session;
  try {
    const job = await db.videoJob.findUniqueOrThrow({ where: { id: p.jobId } });
    if (
      job.status !== "completed" ||
      !job.videoPath ||
      job.videoSha256 !== p.artifactHash ||
      !p.approvedAt
    )
      throw new Error("publication_invalid");
    const metadata = MetadataSchema.parse(p.metadata);
    if (
      approvalHash(job.id, p.artifactHash, p.channelId, metadata) !==
      p.approvalHash
    )
      throw new Error("publication_invalid");
    if (metadata.publishAt && Date.parse(metadata.publishAt) <= Date.now())
      throw new Error("schedule_expired");
    const file = path.resolve("output/jobs", job.id, "video.mp4");
    try {
      await stat(file);
    } catch {
      if (!storageEnabled()) throw new Error("video_unavailable");
      await mkdir(path.dirname(file), { recursive: true });
      await storage().fGetObject(
        bucket(),
        "jobs/" + job.id + "/video.mp4",
        file,
      );
    }
    if (
      createHash("sha256")
        .update(await readFile(file))
        .digest("hex") !== p.artifactHash
    )
      throw new Error("artifact_changed");
    const connection = await db.youtubeConnection.findUniqueOrThrow({
      where: { channelId: p.channelId },
    });
    const tokens = await client.refresh(
      unseal(connection.refreshToken, "youtube:" + connection.channelId),
    );
    const channels = await client.channels(tokens.access_token);
    if (channels.length !== 1 || channels[0].id !== p.channelId)
      throw new Error("youtube_channel_changed");
    const total = (await stat(file)).size;
    if (!session) {
      initiated = true; // An ambiguous initiation must never create a second upload automatically.
      session = await client.start(
        tokens.access_token,
        youtubeMetadata(metadata),
        total,
      );
      await db.publication.update({
        where: { id: p.id, status: "uploading" },
        data: { session: seal(session, "upload:" + p.id) },
      });
    }
    let response = await client.status(session, tokens.access_token, total),
      offset = 0;
    const handle = await open(file, "r");
    try {
      while (response.status === 308) {
        offset = uploadedOffset(response, total);
        if (offset >= total) throw new Error("upload_state_unknown");
        const bytes = Buffer.alloc(Math.min(8 * 1024 * 1024, total - offset));
        const result = await handle.read(bytes, 0, bytes.length, offset);
        if (result.bytesRead !== bytes.length)
          throw new Error("video_read_failed");
        response = await client.chunk(
          session,
          tokens.access_token,
          bytes,
          offset,
          total,
        );
        if (
          response.status === 308 &&
          uploadedOffset(response, total) <= offset
        )
          throw new Error("upload_no_progress");
      }
    } finally {
      await handle.close();
    }
    if (!response.ok) throw new Error("upload_state_unknown");
    const uploaded = await response.json();
    if (
      typeof uploaded.id !== "string" ||
      !/^[a-zA-Z0-9_-]{11}$/.test(uploaded.id)
    )
      throw new Error("upload_state_unknown");
    await db.publication.update({
      where: { id: p.id, status: "uploading" },
      data: {
        status: "uploaded",
        youtubeId: uploaded.id,
        actualPrivacy: uploaded.status?.privacyStatus ?? null,
        error: null,
      },
    });
  } catch {
    await db.publication.updateMany({
      where: { id: p.id, status: "uploading" },
      data: {
        status: initiated ? "uncertain" : "failed",
        error: initiated
          ? "upload_uncertain_resume_existing_session"
          : "publication_validation_or_auth_failed",
      },
    });
  }
}
