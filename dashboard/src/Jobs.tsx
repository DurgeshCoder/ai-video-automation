import PublishVideo from "./components/PublishVideo";
import ResourceFields from "./components/ResourceFields";
import DeleteVideoButton from "./components/DeleteVideoButton";
import ProductionTimeline from "./components/ProductionTimeline";
import StoryboardEditor from "./components/StoryboardEditor";
import {
  applyProductionPreset,
  productionBlockers,
  productionTimeline,
} from "./lib/production";
import { JobRequestSchema } from "../../src/server/contracts";
import { Link } from "react-router-dom";
import { SelectionFields } from "./Profiles";
import type { BrandProfile, YoutubeChannel } from "./api";
import React, { useEffect, useState, useRef } from "react";
import {
  Plus,
  ArrowUpRight,
  RefreshCw,
  Check,
  Download,
  Headphones,
  FileText,
  AlertCircle,
  Copy,
  Smartphone,
  Monitor,
  ShieldCheck,
} from "lucide-react";
import { api, media, type Job, type Settings, type Integrations } from "./api";
import { Button, Field, Modal, Badge, Art, date } from "./ui";
import { Badge as ShadcnBadge } from "./components/ui/badge";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";

export function JobTable({
  jobs,
  open,
  compact = false,
}: {
  jobs: Job[];
  open: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="jobs-table">
        <thead>
          <tr>
            <th>Video</th>
            <th>Status</th>
            {!compact && <th>Providers</th>}
            <th>Created</th>
            <th aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id} onClick={() => open(j.id)}>
              <td>
                <div className="flex items-center gap-3.5">
                  <Art
                    compact
                    kind={
                      j.topic.toLowerCase().includes("code")
                        ? "code"
                        : "diagram"
                    }
                  />
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="job-title truncate block"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(j.id);
                      }}
                    >
                      {j.topic}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                      <span className="font-medium text-zinc-600">
                        {j.request.selection?.brand?.name ?? "Workspace"}
                      </span>
                      <span className="text-zinc-300">·</span>
                      <span>
                        {j.request.selection?.channel?.name ?? "No destination"}
                      </span>
                      <span className="text-zinc-300">·</span>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600">
                        {j.format === "short" ? "9:16 Short" : "16:9 Explainer"}
                      </span>
                    </div>
                  </div>
                </div>
              </td>
              <td>
                <Badge status={j.status} />
              </td>
              {!compact && (
                <td>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-600">
                    {j.request.storyboardProvider} / {j.request.speechProvider}
                  </span>
                </td>
              )}
              <td className="text-xs text-zinc-500 whitespace-nowrap tabular-nums">
                {date(j.createdAt)}
              </td>
              <td className="text-right">
                {!compact && <DeleteVideoButton job={j} />}
                <button
                  type="button"
                  aria-label={`Open ${j.topic}`}
                  className="icon-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    open(j.id);
                  }}
                >
                  <ArrowUpRight size={16} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CreateJob({
  brands,
  channels,
  settings,
  integrations,
  close,
  created,
}: {
  brands: BrandProfile[];
  channels: YoutubeChannel[];
  settings: Settings;
  integrations: Integrations;
  close: () => void;
  created: (j: Job) => void;
}) {
  const [draft, setDraft] = useState(() => {
      const production = applyProductionPreset(settings, "production");
      return productionBlockers(production, integrations).length
        ? settings
        : production;
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const last = useRef({ body: "", key: "" });
  const live =
    draft.storyboardProvider === "openai" ||
    draft.speechProvider === "elevenlabs";

  const blockers = productionBlockers(draft, integrations);
  const production =
    draft.storyboardProvider === "openai" &&
    draft.speechProvider === "elevenlabs";
  const selectedBrand = brands.find((b) => b.id === draft.brandId);
  const selectedChannel = channels.find((c) => c.id === draft.youtubeChannelId);
  const unavailableSelection = Boolean(
    selectedBrand?.archived ||
      selectedChannel?.archived ||
      (draft.brandId && !selectedBrand) ||
      (draft.youtubeChannelId && !selectedChannel),
  );

  return (
    <Modal
      title="Create a new video"
      subtitle="Configure topic, brand identity, and providers. Every job pauses for audio preview approval."
      close={close}
    >
      <form
        className="p-6 space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            if (blockers.length || unavailableSelection)
              throw new Error(
                blockers.join(" ") || "Choose an active brand and destination.",
              );
            const validated = JobRequestSchema.safeParse(draft);
            if (!validated.success)
              throw new Error(
                validated.error.issues[0]?.message ??
                  "Check the video settings.",
              );
            const body = JSON.stringify(validated.data);
            if (last.current.body !== body)
              last.current = { body, key: crypto.randomUUID() };
            created(
              await api<Job>("/jobs", "POST", validated.data, last.current.key),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div
          className="creation-modes"
          role="group"
          aria-label="Generation mode"
        >
          <button
            type="button"
            aria-pressed={production}
            onClick={() =>
              setDraft((d) => applyProductionPreset(d, "production"))
            }
          >
            <strong>Production video</strong>
            <span>OpenAI + ElevenLabs · real voice · API credits</span>
          </button>
          <button
            type="button"
            aria-pressed={
              draft.storyboardProvider === "mock" &&
              draft.speechProvider === "mock"
            }
            onClick={() => setDraft((d) => applyProductionPreset(d, "mock"))}
          >
            <strong>Test the workflow</strong>
            <span>Redis / HTTP samples · synthetic voice · no credits</span>
          </button>
        </div>
        <div className="creation-quality">
          <ShieldCheck size={17} />
          <div>
            <strong>
              {production
                ? "Educational production preset"
                : "Preview your production workflow"}
            </strong>
            <p>
              1080p · 30 FPS · animated scenes · word captions · brand styling
            </p>
            <small>
              {production
                ? "Specific hook, cause-and-effect explanation, short quiz where appropriate, and a useful takeaway. Review generated content before publishing."
                : "Mock output validates the pipeline; use Production for a natural voice and custom topics."}
            </small>
          </div>
        </div>
        <ResourceFields value={draft} onChange={setDraft} />
        <SelectionFields
          workspaceConfig={settings.config}
          value={draft}
          onChange={setDraft}
          brands={brands}
          channels={channels}
        />
        <div className="creation-profile-links">
          <Link to="/profiles" onClick={close}>
            Manage brands & YouTube destinations
          </Link>
          {!channels.some((c) => !c.archived) && (
            <span>No channel saved yet. Add one or choose it later.</span>
          )}
        </div>
        <Field label="Topic">
          <Textarea
            required
            autoFocus
            rows={2}
            maxLength={90}
            className="bg-white"
            value={draft.generation.topic}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                generation: { ...d.generation, topic: e.target.value },
              }))
            }
            placeholder="How Redis Caching Works"
          />
        </Field>
        <div className="field">
          <span>Video format</span>
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                id: "short",
                label: "YouTube Short",
                spec: "1080 × 1920 · 9:16",
                icon: Smartphone,
              },
              {
                id: "landscape",
                label: "Explainer",
                spec: "1920 × 1080 · 16:9",
                icon: Monitor,
              },
            ].map((fmt) => {
              const active = draft.generation.format === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      generation: {
                        ...d.generation,
                        format: fmt.id as "short" | "landscape",
                        targetSeconds:
                          fmt.id === "short"
                            ? Math.min(d.generation.targetSeconds, 180)
                            : d.generation.targetSeconds,
                      },
                    }))
                  }
                  className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                    active
                      ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-600/15"
                      : "border-zinc-200 bg-white hover:border-zinc-300"
                  }`}
                >
                  <div
                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? "bg-blue-600 text-white"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    <fmt.icon size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900">
                      {fmt.label}
                    </div>
                    <div className="text-xs text-zinc-500 tabular-nums">
                      {fmt.spec}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        <details className="creation-advanced">
          <summary>
            Adjust duration, scenes & providers{" "}
            <span>
              {draft.generation.targetSeconds}s target ·{" "}
              {draft.generation.maxScenes} scenes
            </span>
          </summary>
          <div className="form-grid mt-4">
            <Field label="Target duration (seconds)">
              <Input
                type="number"
                className="bg-white tabular-nums"
                min={15}
                max={draft.generation.format === "short" ? 180 : 600}
                value={draft.generation.targetSeconds}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    generation: {
                      ...d.generation,
                      targetSeconds: +e.target.value,
                    },
                  }))
                }
              />
            </Field>
            <Field label="Maximum scenes">
              <Input
                type="number"
                className="bg-white tabular-nums"
                min={3}
                max={12}
                value={draft.generation.maxScenes}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    generation: { ...d.generation, maxScenes: +e.target.value },
                  }))
                }
              />
            </Field>
            <Field label="Storyboard provider">
              <select
                className="studio-select"
                value={draft.storyboardProvider}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    storyboardProvider: e.target.value as "mock" | "openai",
                  }))
                }
              >
                <option value="mock">Mock · Redis / HTTP samples</option>
                <option value="openai">OpenAI · any topic</option>
              </select>
            </Field>
            <Field label="Voiceover provider">
              <select
                className="studio-select"
                value={draft.speechProvider}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    speechProvider: e.target.value as "mock" | "elevenlabs",
                  }))
                }
              >
                <option value="mock">Mock · synthetic test voice</option>
                <option value="elevenlabs">ElevenLabs · saved voice</option>
              </select>
            </Field>
          </div>
          <Field label="Narration brand name">
            <Input
              required
              maxLength={48}
              className="bg-white"
              disabled={!!draft.brandId}
              value={draft.generation.channel}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  generation: { ...d.generation, channel: e.target.value },
                  config: d.config
                    ? {
                        ...d.config,
                        brand: {
                          ...d.config.brand,
                          channelName: e.target.value,
                        },
                      }
                    : undefined,
                }))
              }
            />
          </Field>
        </details>
        <Field
          label="Context or source notes"
          hint={`Optional points to cover (${draft.generation.sourceNotes.length} / 6000 characters).`}
        >
          <Textarea
            rows={3}
            maxLength={6000}
            className="bg-white"
            placeholder="Key concepts, constraints, or examples to emphasize..."
            value={draft.generation.sourceNotes}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                generation: { ...d.generation, sourceNotes: e.target.value },
              }))
            }
          />
        </Field>
        <div className="info-note">
          <Headphones size={17} />
          <p>
            {live
              ? integrations.liveEnabled
                ? "Live providers consume API credits. You will review and approve the first-scene audio preview before full rendering begins."
                : "Live jobs are disabled on this server. Select mock providers or enable ALLOW_LIVE_PROVIDERS=true in .env."
              : "Mock mode supports Redis caching and HTTP topics and uses zero API credits."}
          </p>
        </div>
        {blockers.length > 0 && (
          <div role="alert" className="error-banner">
            <div>
              {blockers.map((reason) => (
                <p key={reason}>{reason}</p>
              ))}
              <Link to="/integrations" onClick={close} className="underline">
                Open integrations
              </Link>
            </div>
          </div>
        )}
        {unavailableSelection && (
          <p role="alert" className="error-banner">
            Choose an active brand and YouTube destination.
          </p>
        )}
        <div className="creation-summary">
          <span>{selectedBrand?.name ?? "Workspace brand"}</span>
          <span>→</span>
          <span>{selectedChannel?.name ?? "Destination later"}</span>
          <small>
            {draft.reviewScript
              ? "First: script review & edit. Then: voice preview → full video."
              : "First: audio preview. After your approval: full video and download."}
          </small>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={!!draft.reviewScript}
            onChange={(e) =>
              setDraft((d) => ({ ...d, reviewScript: e.target.checked }))
            }
          />
          <span>Review & edit script before generating voiceover</span>
        </label>
        {error && (
          <div role="alert" className="error-banner">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="flex justify-end gap-2.5 border-t border-zinc-100 pt-4">
          <Button secondary type="button" onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={blockers.length > 0 || unavailableSelection}
            busy={busy}
          >
            <Plus size={15} />
            Create video · preview first
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function JobDetail({
  id,
  close,
  changed,
  notify,
}: {
  id: string;
  close: () => void;
  changed: () => Promise<void>;
  notify: (s: string) => void;
}) {
  const [job, setJob] = useState<Job | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [url, setUrl] = useState(""),
    [loadingMedia, setLoadingMedia] = useState(false),
    [raw, setRaw] = useState(false),
    [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const data = await api<Job>(`/jobs/${id}`);
        if (mounted) setJob(data);
      } catch (e) {
        if (mounted) setError((e as Error).message);
      }
    }
    void load();
    const t = setInterval(load, 3000);
    return () => {
      mounted = false;
      clearInterval(t);
    };
  }, [id]);

  const resource = job?.artifacts.video ?? job?.artifacts.preview;
  useEffect(() => {
    let disposed = false,
      blob = "";
    setUrl("");
    if (resource) {
      setLoadingMedia(true);
      media(resource)
        .then((u) => {
          blob = u;
          if (disposed) URL.revokeObjectURL(u);
          else setUrl(u);
        })
        .catch((e) => {
          if (!disposed) setError(e.message);
        })
        .finally(() => {
          if (!disposed) setLoadingMedia(false);
        });
    }
    return () => {
      disposed = true;
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [resource]);

  async function act(action: string, body: unknown) {
    setBusy(true);
    setError("");
    try {
      setJob(await api<Job>(`/jobs/${id}/${action}`, "POST", body));
      await changed();
      notify(
        action === "retry"
          ? "Job queued for retry."
          : "Audio approved. Full production is queued.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const hash = job?.videoSha256 ?? job?.previewSha256;
  const audioApproved = job
    ? productionTimeline(job)[2].state === "done"
    : false;

  return (
    <Modal
      title={job?.topic ?? "Loading video…"}
      subtitle={`${job?.request.selection?.brand?.name ?? "Workspace brand"} · ${job?.request.selection?.channel?.name ?? "No YouTube destination selected"}`}
      close={close}
      wide
    >
      {!job ? (
        <div className="p-8 text-sm text-zinc-500">
          {error || "Loading job details…"}
        </div>
      ) : (
        <div>
          {job.status === "deleting" ? (
            <p role="status">File cleanup pending. Retry deletion to finish.</p>
          ) : (
            <ProductionTimeline job={job} />
          )}
          <div className="detail-grid">
            <div className="detail-media">
              <div className="flex justify-between items-center mb-4">
                <Badge status={job.status} />
                <ShadcnBadge
                  variant="outline"
                  className="bg-white text-zinc-600"
                >
                  {job.format === "short" ? "9:16 · 1080p" : "16:9 · 1080p"}
                </ShadcnBadge>
              </div>
              {job.artifacts.video && url ? (
                <video src={url} controls className="review-video" />
              ) : (
                <>
                  <Art />
                  <div className="audio-review">
                    <div className="flex size-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                      <Headphones size={20} />
                    </div>
                    <h3>
                      {audioApproved
                        ? "Approved voice preview"
                        : "Listen before you render"}
                    </h3>
                    <p>
                      {audioApproved
                        ? "Your audio is approved. You can replay the preview while production continues."
                        : job.artifacts.preview
                          ? "Check pronunciation, pacing, and tone before approving full rendering."
                          : "Your first-scene audio preview will appear here once generated."}
                    </p>
                    {url && <audio controls src={url} />}
                  </div>
                </>
              )}
              {loadingMedia && (
                <p className="text-xs text-zinc-500 mt-4">
                  Loading protected media…
                </p>
              )}
              {hash && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
                  <ShieldCheck size={14} className="text-blue-600 shrink-0" />
                  <span className="truncate font-mono">
                    SHA-256: {hash.slice(0, 16)}…
                  </span>
                </div>
              )}
              {url && (
                <a
                  href={url}
                  download={`${job.topic}.${job.artifacts.video ? "mp4" : "wav"}`}
                  className="text-link mt-4"
                >
                  <Download size={15} />
                  Download {job.artifacts.video ? "MP4 video" : "WAV preview"}
                </a>
              )}
            </div>
            <div className="p-6">
              <p className="eyebrow mb-3">PRODUCTION DETAILS</p>
              <dl className="detail-list">
                <div>
                  <dt>Current stage</dt>
                  <dd>
                    {job.status === "completed"
                      ? "Ready to review"
                      : job.status === "awaiting_script_approval"
                        ? "Awaiting script review"
                        : job.status === "awaiting_audio_approval"
                          ? "Awaiting audio approval"
                          : job.stage.replaceAll("_", " ")}
                  </dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd className="tabular-nums">
                    {new Date(job.createdAt).toLocaleString()}
                  </dd>
                </div>
                <div>
                  <dt>Attempt</dt>
                  <dd className="tabular-nums">{job.attempt} / 3</dd>
                </div>
                <div>
                  <dt>Storyboard</dt>
                  <dd>{job.request.storyboardProvider}</dd>
                </div>
                <div>
                  <dt>Voiceover</dt>
                  <dd>{job.request.speechProvider}</dd>
                </div>
                <div>
                  <dt>Publication</dt>
                  <dd>
                    {job.publication
                      ? job.publication.status +
                        (job.publication.actualPrivacy
                          ? " · " + job.publication.actualPrivacy
                          : "")
                      : "Not uploaded · review required"}
                  </dd>
                </div>
              </dl>
              {job.error && (
                <div role="alert" className="error-banner mt-4">
                  <AlertCircle size={16} className="shrink-0" />
                  <span className="capitalize">
                    {job.error.replaceAll("_", " ")}
                  </span>
                </div>
              )}
              {error && (
                <div role="alert" className="error-banner mt-4">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}
              {job.status === "awaiting_script_approval" && (
                <div className="approval-box">
                  <h3>Review script before voiceover</h3>
                  <p>
                    Inspect or edit scenes below, then approve to generate Scene 1
                    audio preview. No voiceover credits are spent until you
                    approve.
                  </p>
                </div>
              )}
              {job.status === "awaiting_audio_approval" && (
                <div className="approval-box">
                  <h3>Approve audio preview?</h3>
                  <p>
                    Approving binds to this audio hash and queues full narration
                    and video rendering. Live providers use credits. This does
                    not publish your video.
                  </p>
                  <Button
                    className="w-full justify-center"
                    busy={busy}
                    onClick={() =>
                      act("approve-audio", { previewSha256: job.previewSha256 })
                    }
                  >
                    <Check size={16} />
                    Approve audio & render
                  </Button>
                </div>
              )}
              {job.status === "failed" && job.attempt < 3 && (
                <div className="mt-4">
                  <Button
                    secondary
                    className="w-full justify-center"
                    busy={busy}
                    onClick={() => act("retry", {})}
                  >
                    <RefreshCw size={15} />
                    Retry from saved progress
                  </Button>
                </div>
              )}
              <div className="mt-5 flex items-center justify-between border-t border-zinc-100 pt-4">
                <button
                  type="button"
                  className="text-link text-xs"
                  onClick={() => setRaw(!raw)}
                >
                  <FileText size={14} />
                  {raw ? "Hide" : "Inspect"} saved configuration
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-800"
                  onClick={() => {
                    void navigator.clipboard?.writeText(job.id);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? (
                    <Check size={13} className="text-blue-600" />
                  ) : (
                    <Copy size={13} />
                  )}
                  <span className="font-mono">{job.id.slice(0, 8)}</span>
                </button>
              </div>
              <div className="mt-4">
                <PublishVideo job={job} />
                <DeleteVideoButton job={job} onDeleted={close} />
              </div>
              {raw && (
                <pre className="json-preview mt-3">
                  {JSON.stringify(job.request, null, 2)}
                </pre>
              )}
            </div>
          </div>
          <StoryboardEditor
            job={job}
            onUpdated={async (next) => {
              if (next) setJob(next);
              await changed();
            }}
            notify={notify}
          />
        </div>
      )}
    </Modal>
  );
}
