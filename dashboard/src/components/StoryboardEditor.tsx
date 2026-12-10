import { useEffect, useState } from "react";
import { Check, FileEdit, Save, AlertCircle } from "lucide-react";
import { api, type Job } from "../api";
import { Button, Field } from "../ui";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import type { Storyboard } from "../../../src/domain/storyboard";

type StoryboardPayload = {
  storyboard: Storyboard;
  seo: { title: string; description: string; tags: string[] } | null;
  review: { estimatedSeconds?: number; notes?: string[] } | null;
  editable: boolean;
};

export default function StoryboardEditor({
  job,
  onUpdated,
  notify,
}: {
  job: Job;
  onUpdated: (job?: Job) => Promise<void>;
  notify: (msg: string) => void;
}) {
  const [data, setData] = useState<StoryboardPayload | null>(null);
  const [draft, setDraft] = useState<Storyboard | null>(null);
  const [open, setOpen] = useState(job.status === "awaiting_script_approval");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (job.status === "awaiting_script_approval") setOpen(true);
  }, [job.status]);

  useEffect(() => {
    let active = true;
    if (job.stage === "generating" && job.status !== "awaiting_script_approval")
      return;
    api<StoryboardPayload>(`/jobs/${job.id}/storyboard`)
      .then((res) => {
        if (!active) return;
        setData(res);
        if (!dirty) setDraft(res.storyboard);
      })
      .catch(() => {
        /* Storyboard not created yet */
      });
    return () => {
      active = false;
    };
  }, [job.id, job.status, job.stage, dirty]);

  if (!data || !draft) return null;

  const updateScene = (index: number, patch: Record<string, unknown>) => {
    setDirty(true);
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            scenes: prev.scenes.map((s, i) =>
              i === index
                ? ({ ...s, ...patch } as Storyboard["scenes"][number])
                : s,
            ),
          }
        : prev,
    );
  };

  async function save(andApprove = false) {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      const saved = await api<{ storyboard: Storyboard; job: Job }>(
        `/jobs/${job.id}/storyboard`,
        "PUT",
        { storyboard: draft, ...(data?.seo ? { seo: data.seo } : {}) },
      );
      setDirty(false);
      setDraft(saved.storyboard);
      if (andApprove && saved.job.status === "awaiting_script_approval") {
        const next = await api<Job>(
          `/jobs/${job.id}/approve-script`,
          "POST",
          {},
        );
        await onUpdated(next);
        notify("Script approved. Generating Scene 1 voice preview.");
      } else {
        await onUpdated(saved.job);
        notify(
          job.status === "awaiting_audio_approval"
            ? "Script saved. Regenerating voice preview."
            : "Script changes saved.",
        );
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function approveOnly() {
    setBusy(true);
    setError("");
    try {
      const next = await api<Job>(`/jobs/${job.id}/approve-script`, "POST", {});
      await onUpdated(next);
      notify("Script approved. Generating Scene 1 voice preview.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">SCRIPT & SCENES</p>
          <p className="text-xs text-zinc-500">
            {draft.scenes.length} scenes · Est.{" "}
            {data.review?.estimatedSeconds ?? "—"}s
            {data.editable
              ? " · Edit narration, code, quiz or cues before rendering"
              : " · Read-only while processing/completed"}
          </p>
        </div>
        <Button
          secondary
          size="sm"
          type="button"
          onClick={() => setOpen((v) => !v)}
        >
          <FileEdit size={14} />
          {open
            ? "Hide script"
            : data.editable
              ? "Review / edit script"
              : "View script"}
        </Button>
      </div>

      {data.review?.notes?.length ? (
        <ul className="mt-3 list-disc pl-5 text-xs text-amber-700 space-y-1">
          {data.review.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : null}

      {open && (
        <div className="mt-4 space-y-4">
          {draft.scenes.map((scene, idx) => (
            <div
              key={scene.id}
              className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between text-xs font-medium text-zinc-600">
                <span>
                  Scene {idx + 1} ·{" "}
                  <strong className="uppercase">{scene.type}</strong>
                </span>
                <span className="font-mono text-zinc-400">{scene.id}</span>
              </div>
              <Field label="Title (English)">
                <Input
                  className="bg-white"
                  disabled={!data.editable}
                  value={scene.title}
                  maxLength={90}
                  onChange={(e) => updateScene(idx, { title: e.target.value })}
                />
              </Field>
              <Field
                label="Narration (Hindi Devanagari + English tech terms)"
                hint={`${scene.narration.length}/600 chars`}
              >
                <Textarea
                  rows={2}
                  className="bg-white"
                  disabled={!data.editable}
                  value={scene.narration}
                  maxLength={600}
                  onChange={(e) =>
                    updateScene(idx, { narration: e.target.value })
                  }
                />
              </Field>
              <Field
                label="Subtitles (Roman Hinglish)"
                hint="One display word per narration word, in the same order. Editing narration may require updating these words."
              >
                <Textarea
                  disabled={!data.editable}
                  rows={2}
                  value={scene.captionWords?.join(" ") ?? ""}
                  placeholder="Optional for older videos; otherwise original speech text is displayed"
                  onChange={(e) =>
                    updateScene(idx, {
                      captionWords: e.target.value.trim()
                        ? e.target.value.trim().split(/\s+/)
                        : undefined,
                    })
                  }
                />
              </Field>
              {(scene.type === "title" || scene.type === "outro") && (
                <Field label="Subtitle">
                  <Input
                    className="bg-white"
                    disabled={!data.editable}
                    value={scene.subtitle}
                    maxLength={90}
                    onChange={(e) =>
                      updateScene(idx, { subtitle: e.target.value })
                    }
                  />
                </Field>
              )}
              {scene.type === "code" && (
                <>
                  <Field label="Code (max 9 lines, 46 chars/line)">
                    <Textarea
                      rows={4}
                      className="bg-white font-mono text-xs"
                      disabled={!data.editable}
                      value={scene.code}
                      onChange={(e) =>
                        updateScene(idx, { code: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Code note">
                    <Input
                      className="bg-white"
                      disabled={!data.editable}
                      value={scene.note}
                      maxLength={90}
                      onChange={(e) =>
                        updateScene(idx, { note: e.target.value })
                      }
                    />
                  </Field>
                </>
              )}
              {(scene.type === "text" || scene.type === "comparison") && (
                <Field label="Visual layout">
                  <select
                    className="studio-select"
                    disabled={!data.editable}
                    value={scene.variant ?? ""}
                    onChange={(e) =>
                      updateScene(idx, { variant: e.target.value || undefined })
                    }
                  >
                    <option value="">Brand default</option>
                    {(scene.type === "text"
                      ? ["cards", "list", "pipeline"]
                      : ["table", "cards", "spotlight"]
                    ).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {scene.type === "text" && (
                <div className="space-y-2">
                  {scene.points.map((pt, pi) => (
                    <Field key={pi} label={`Point ${pi + 1}`}>
                      <Input
                        className="bg-white"
                        disabled={!data.editable}
                        value={pt}
                        maxLength={90}
                        onChange={(e) =>
                          updateScene(idx, {
                            points: scene.points.map((p, k) =>
                              k === pi ? e.target.value : p,
                            ),
                          })
                        }
                      />
                    </Field>
                  ))}
                </div>
              )}
              {scene.type === "quiz" && (
                <div className="space-y-2">
                  <Field label="Question">
                    <Input
                      className="bg-white"
                      disabled={!data.editable}
                      value={scene.question}
                      maxLength={96}
                      onChange={(e) =>
                        updateScene(idx, { question: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Explanation">
                    <Input
                      className="bg-white"
                      disabled={!data.editable}
                      value={scene.explanation}
                      maxLength={120}
                      onChange={(e) =>
                        updateScene(idx, { explanation: e.target.value })
                      }
                    />
                  </Field>
                </div>
              )}
              {scene.type === "diagram" && (
                <div className="space-y-2">
                  {scene.edges.map((edge, ei) => (
                    <div key={ei} className="grid grid-cols-2 gap-2">
                      <Field label={`Step ${ei + 1} label`}>
                        <Input
                          className="bg-white"
                          disabled={!data.editable}
                          value={edge.label}
                          maxLength={90}
                          onChange={(e) =>
                            updateScene(idx, {
                              edges: scene.edges.map((ed, k) =>
                                k === ei
                                  ? { ...ed, label: e.target.value }
                                  : ed,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={`Step ${ei + 1} cue`}>
                        <Input
                          className="bg-white"
                          disabled={!data.editable}
                          value={edge.cue ?? ""}
                          maxLength={100}
                          placeholder="Exact phrase from narration"
                          onChange={(e) =>
                            updateScene(idx, {
                              edges: scene.edges.map((ed, k) =>
                                k === ei
                                  ? {
                                      ...ed,
                                      cue: e.target.value.trim()
                                        ? e.target.value
                                        : undefined,
                                    }
                                  : ed,
                              ),
                            })
                          }
                        />
                      </Field>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {error && (
            <div role="alert" className="error-banner">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {data.editable && (
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {dirty && (
                <Button
                  secondary
                  type="button"
                  busy={busy}
                  onClick={() => void save(false)}
                >
                  <Save size={14} />
                  {job.status === "awaiting_audio_approval"
                    ? "Save & regenerate voice preview"
                    : "Save script changes"}
                </Button>
              )}
              {job.status === "awaiting_script_approval" && (
                <Button
                  type="button"
                  busy={busy}
                  onClick={() => (dirty ? void save(true) : void approveOnly())}
                >
                  <Check size={14} />
                  {dirty
                    ? "Save & approve script"
                    : "Approve script & generate voice preview"}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
