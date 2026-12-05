import { useState } from "react";
import { Trash2 } from "lucide-react";
import { api, type Job } from "../api";
import { Button, ConfirmModal } from "../ui";
import { useStudio } from "../store/studio";

export default function DeleteVideoButton({
  job,
  onDeleted,
}: {
  job: Job;
  onDeleted?: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const allowed = [
    "completed",
    "failed",
    "awaiting_audio_approval",
    "deleting",
  ].includes(job.status);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await api("/jobs/" + job.id, "DELETE");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not delete video. Try again.",
      );
      setBusy(false);
      return;
    }
    setBusy(false);
    setConfirm(false);
    const s = useStudio.getState();
    if (s.selected === job.id) s.patch({ selected: null });
    onDeleted?.();
    s.notify("Video deleted.");
    void s
      .refresh()
      .catch(() =>
        s.notify("Video deleted. Refresh the library to update the list."),
      );
  }
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Button
        secondary
        disabled={!allowed}
        title={
          allowed
            ? "Delete video and its generated files"
            : "Wait for this job to finish before deleting"
        }
        aria-label={`Delete ${job.topic}`}
        onClick={() => {
          setError("");
          setConfirm(true);
        }}
      >
        <Trash2 size={14} />{" "}
        {job.status === "deleting" ? "Retry deletion" : "Delete video"}
      </Button>
      {confirm && (
        <ConfirmModal
          title="Delete this video permanently?"
          description={
            error ||
            `“${job.topic}” and its generated video, preview and project files will be removed. This cannot be undone. Shared audio cache, branding and automations are kept.`
          }
          confirmLabel={error ? "Retry deletion" : "Delete permanently"}
          destructive
          busy={busy}
          onCancel={() => setConfirm(false)}
          onConfirm={() => void remove()}
        />
      )}
    </div>
  );
}
