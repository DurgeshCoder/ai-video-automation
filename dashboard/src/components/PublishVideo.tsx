import { useEffect, useState } from "react";
import { Video } from "lucide-react";
import { api, type Job } from "../api";
import { Button, Field, Modal, ConfirmModal } from "../ui";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import type { PublicationMetadata } from "../../../src/server/integrations/publication-contract";
import type { Connection } from "../pages/Resources";
interface Publication {
  id: string;
  status: string;
  metadata: PublicationMetadata;
  approvalHash: string;
  channelProfileId: string;
  channelId: string;
  youtubeId: string | null;
  error: string | null;
  actualPrivacy: string | null;
  canResume: boolean;
}
interface Details {
  publication: Publication | null;
  suggested: PublicationMetadata;
  channelProfileId: string | null;
  publishingEnabled: boolean;
}
export default function PublishVideo({ job }: { job: Job }) {
  const [open, setOpen] = useState(false);
  if (job.status !== "completed") return null;
  return (
    <>
      <Button secondary onClick={() => setOpen(true)}>
        <Video size={16} />
        Review YouTube publishing
      </Button>
      {open && <Editor job={job} close={() => setOpen(false)} />}
    </>
  );
}
function Editor({ job, close }: { job: Job; close: () => void }) {
  const [tagsText, setTagsText] = useState("");
  const [details, setDetails] = useState<Details | null>(null),
    [metadata, setMetadata] = useState<PublicationMetadata | null>(null),
    [channel, setChannel] = useState(""),
    [channels, setChannels] = useState<Connection[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [dirty, setDirty] = useState(false),
    [confirm, setConfirm] = useState(false);
  const base = "/jobs/" + job.id + "/publication";
  useEffect(() => {
    let active = true;
    Promise.all([
      api<Details>(base),
      api<{ items: Connection[] }>("/youtube/connections"),
    ])
      .then(([d, c]) => {
        if (active) {
          setDetails(d);
          setMetadata(d.publication?.metadata ?? d.suggested);
          setTagsText((d.publication?.metadata ?? d.suggested).tags.join(", "));
          setChannel(
            d.publication?.channelProfileId ?? d.channelProfileId ?? "",
          );
          setChannels(c.items);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [base]);
  const status = details?.publication?.status;
  useEffect(() => {
    if (!status || !["queued", "uploading"].includes(status)) return;
    const timer = setInterval(
      () =>
        void api<Details>(base)
          .then(setDetails)
          .catch((e) => setError(e.message)),
      3000,
    );
    return () => clearInterval(timer);
  }, [base, status]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const editable =
    !status ||
    status === "draft" ||
    (status === "failed" && !details?.publication?.canResume);
  const change = (patch: Partial<PublicationMetadata>) => {
    setMetadata({ ...metadata!, ...patch });
    setDirty(true);
  };
  return (
    <Modal
      title="Review & publish to YouTube"
      subtitle="Approval applies to this exact video, channel and metadata."
      close={close}
    >
      <div className="p-6 space-y-4">
        {error && (
          <p role="alert" className="error-banner">
            {error}
          </p>
        )}
        {!metadata || !details ? (
          <p>Loading publishing details…</p>
        ) : (
          <>
            <p className="text-sm">
              Status: <strong>{status ?? "Not prepared"}</strong>
              {details.publication?.actualPrivacy &&
                " · YouTube privacy: " + details.publication.actualPrivacy}
            </p>
            {details.publication?.error && (
              <p role="alert" className="text-sm text-red-500">
                {details.publication.error.replaceAll("_", " ")}. No new upload
                is started automatically.
              </p>
            )}
            {details.publication?.youtubeId && (
              <a
                className="text-link"
                href={
                  "https://www.youtube.com/watch?v=" +
                  details.publication.youtubeId
                }
                target="_blank"
                rel="noreferrer"
              >
                Open uploaded video on YouTube
              </a>
            )}
            <fieldset disabled={!editable || busy} className="space-y-4">
              <Field label="Connected YouTube channel">
                <select
                  value={channel}
                  onChange={(e) => {
                    setChannel(e.target.value);
                    setDirty(true);
                  }}
                >
                  <option value="">Select OAuth-connected channel</option>
                  {channels.map((c) => (
                    <option key={c.id} value={c.channelProfileId}>
                      {c.name} · {c.channelId}
                    </option>
                  ))}
                </select>
              </Field>
              {!channels.length && (
                <p className="text-sm text-zinc-500">
                  Connect a channel in Accounts & media first.
                </p>
              )}
              <Field label="Title">
                <Input
                  maxLength={100}
                  value={metadata.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </Field>
              <Field label="Description">
                <Textarea
                  rows={6}
                  maxLength={5000}
                  value={metadata.description}
                  onChange={(e) => change({ description: e.target.value })}
                />
              </Field>
              <Field label="Tags (comma separated)">
                <Input
                  value={tagsText}
                  onChange={(e) => {
                    setTagsText(e.target.value);
                    change({
                      tags: e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    });
                  }}
                />
              </Field>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Visibility">
                  <select
                    value={metadata.privacy}
                    onChange={(e) =>
                      change({
                        privacy: e.target
                          .value as PublicationMetadata["privacy"],
                        publishAt: null,
                      })
                    }
                  >
                    <option value="private">Private</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="public">Public</option>
                  </select>
                </Field>
                {metadata.privacy === "private" && (
                  <Field label="Schedule public release (your local timezone)">
                    <Input
                      type="datetime-local"
                      value={
                        metadata.publishAt
                          ? new Date(
                              Date.parse(metadata.publishAt) -
                                new Date(
                                  metadata.publishAt,
                                ).getTimezoneOffset() *
                                  60000,
                            )
                              .toISOString()
                              .slice(0, 16)
                          : ""
                      }
                      onChange={(e) =>
                        change({
                          publishAt: e.target.value
                            ? new Date(e.target.value).toISOString()
                            : null,
                        })
                      }
                    />
                  </Field>
                )}
              </div>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={metadata.madeForKids}
                  onChange={(e) => change({ madeForKids: e.target.checked })}
                />
                This video is made for kids
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={metadata.containsSyntheticMedia}
                  onChange={(e) =>
                    change({ containsSyntheticMedia: e.target.checked })
                  }
                />
                Disclose realistic altered or synthetic content
              </label>
              <div className="flex flex-wrap gap-2">
                <Button
                  secondary
                  type="button"
                  onClick={() =>
                    void run(async () => {
                      const seo = await api<{
                        title: string;
                        description: string;
                        tags: string[];
                      }>(base + "/seo", "POST", {
                        confirmPaidGeneration: true,
                      });
                      setTagsText(seo.tags.join(", "));
                      change(seo);
                    })
                  }
                >
                  Generate SEO with OpenAI (uses credits)
                </Button>
                <Button
                  type="button"
                  disabled={
                    !channels.some((c) => c.channelProfileId === channel) ||
                    !metadata.title
                  }
                  onClick={() =>
                    void run(async () => {
                      const publication = await api<Publication>(base, "PUT", {
                        channelProfileId: channel,
                        metadata,
                        expectedHash: details.publication?.approvalHash ?? null,
                      });
                      setDetails({ ...details, publication });
                      setDirty(false);
                    })
                  }
                >
                  Save publishing draft
                </Button>
              </div>
            </fieldset>
            <p className="text-xs text-zinc-500">
              Video SHA-256: {job.videoSha256?.slice(0, 20)}… · Music credits
              must stay in the description. Scheduled release must be at least
              10 minutes in the future. Google may restrict uploads to private
              until the API project is audited.
            </p>
            {!details.publishingEnabled && (
              <p className="text-sm">
                Publishing is disabled on this server. Enable
                ALLOW_YOUTUBE_PUBLISHING in .env when ready.
              </p>
            )}
            {editable && (
              <Button
                disabled={
                  !details.publication ||
                  dirty ||
                  !details.publishingEnabled ||
                  busy
                }
                onClick={() => setConfirm(true)}
              >
                Approve & upload this video
              </Button>
            )}
            {details.publication?.canResume && (
              <Button
                disabled={!details.publishingEnabled || busy}
                onClick={() =>
                  void run(async () => {
                    await api(base + "/resume", "POST", { confirm: true });
                    setDetails(await api<Details>(base));
                  })
                }
              >
                Resume existing upload
              </Button>
            )}
            {confirm && (
              <ConfirmModal
                title={
                  metadata.publishAt
                    ? "Approve scheduled public release?"
                    : `Approve ${metadata.privacy} upload?`
                }
                description={`“${metadata.title}” will be uploaded to ${channels.find((c) => c.channelProfileId === channel)?.name ?? channel}.${metadata.publishAt ? " Public release: " + new Date(metadata.publishAt).toLocaleString() : " Visibility: " + metadata.privacy + ". This is separate from audio approval."}`}
                confirmLabel="Approve this upload"
                busy={busy}
                onCancel={() => setConfirm(false)}
                onConfirm={() =>
                  void run(async () => {
                    await api(base + "/approve", "POST", {
                      approvalHash: details.publication!.approvalHash,
                      confirm: true,
                    });
                    setConfirm(false);
                    setDetails(await api<Details>(base));
                  })
                }
              />
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
