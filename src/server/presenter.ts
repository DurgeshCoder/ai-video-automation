import type { VideoJob, Publication } from "../generated/prisma/client";
export function publicJob(j: VideoJob, publication?: Publication | null) {
  return {
    id: j.id,
    topic: (j.request as any).generation?.topic ?? "Untitled video",
    format: (j.request as any).generation?.format ?? "short",
    request: j.request,
    status: j.status,
    stage: j.stage,
    attempt: j.attempt,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt,
    error: j.errorCode,
    previewSha256: j.previewSha256,
    videoSha256: j.videoSha256,
    reviewRequired: true,
    publishApproved: !!publication?.approvedAt,
    publication: publication
      ? {
          status: publication.status,
          youtubeId: publication.youtubeId,
          actualPrivacy: publication.actualPrivacy,
        }
      : null,
    artifacts: {
      preview:
        j.previewPath && !["deleting", "deleted"].includes(j.status)
          ? `/v1/jobs/${j.id}/artifacts/preview`
          : null,
      video:
        j.status === "completed" ? `/v1/jobs/${j.id}/artifacts/video` : null,
    },
  };
}
