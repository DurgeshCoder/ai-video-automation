import { deleteObjects } from "./integrations/storage";
import { db } from "./runtime";
import { removeJobFiles } from "./job-files";
export async function deleteJob(id: string) {
  const claim = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "VideoJob" WHERE id=${id}::uuid FOR UPDATE`;
    const publication = await tx.publication.findUnique({
      where: { jobId: id },
    });
    if (
      publication &&
      ["queued", "uploading", "uncertain"].includes(publication.status)
    )
      return { count: 0, blocked: true };
    return tx.videoJob.updateMany({
      where: {
        id,
        status: { in: ["completed", "failed", "awaiting_audio_approval"] },
      },
      data: {
        status: "deleting",
        stage: "deleting",
        dispatchPending: false,
        revision: { increment: 1 },
      },
    });
  });
  if ("blocked" in claim)
    return { status: 409, error: "publication_in_progress" };
  if (!claim.count) {
    const job = await db.videoJob.findUnique({ where: { id } });
    if (!job) return { status: 404, error: "not_found" };
    if (job.status === "deleted") return { status: 204 };
    if (job.status !== "deleting") return { status: 409, error: "job_active" };
  }
  try {
    await deleteObjects("jobs/" + id + "/");
    await removeJobFiles(id);
  } catch {
    await db.videoJob.updateMany({
      where: { id, status: "deleting" },
      data: { errorCode: "delete_cleanup_failed" },
    });
    return { status: 503, error: "delete_cleanup_failed" };
  }
  await db.$transaction([
    db.videoJob.updateMany({
      where: { id, status: "deleting" },
      data: {
        status: "deleted",
        stage: "deleted",
        errorCode: null,
        generationDir: null,
        previewPath: null,
        previewSha256: null,
        approvedPreviewSha256: null,
        videoPath: null,
        videoSha256: null,
      },
    }),
    db.automation.updateMany({
      where: { lastJobId: id },
      data: { lastJobId: null },
    }),
  ]);
  return { status: 204 };
}
