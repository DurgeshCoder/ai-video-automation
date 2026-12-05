import ResourceFields from "./components/ResourceFields";
import { SelectionFields } from "./Profiles";
import type { BrandProfile, YoutubeChannel } from "./api";
import React, { useState, useRef } from "react";
import {
  Plus,
  Zap,
  Clock3,
  Play,
  Pause,
  Trash2,
  Pencil,
  ArrowUpRight,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { api, type Automation, type Settings } from "./api";
import { Button, Field, Modal, ConfirmModal, Empty } from "./ui";
import { Badge as ShadcnBadge } from "./components/ui/badge";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";

export default function Automations({
  brands,
  channels,
  items,
  settings,
  refresh,
  notify,
  openJob,
}: {
  brands: BrandProfile[];
  channels: YoutubeChannel[];
  items: Automation[];
  settings: Settings;
  refresh: () => Promise<void>;
  notify: (s: string) => void;
  openJob: (id: string) => void;
}) {
  const [edit, setEdit] = useState<Automation | "new" | null>(null),
    [confirmDelete, setConfirmDelete] = useState<Automation | null>(null),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState("");
  const keys = useRef<Record<string, string>>({});

  async function action(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    setError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SCHEDULED QUEUES</p>
          <h1>Automations</h1>
          <p>
            Configure recurring topic queues. Every generated job still stops
            for audio approval.
          </p>
        </div>
        <Button onClick={() => setEdit("new")}>
          <Plus size={16} />
          New automation
        </Button>
      </div>
      <div className="automation-banner">
        <div className="rounded-xl bg-white/10 p-2.5 text-blue-300">
          <Zap size={22} />
        </div>
        <div>
          <h2>Automated topic rotation with human review</h2>
          <p>
            Topics advance sequentially on your interval. Previews arrive ready
            for your voice check.
          </p>
        </div>
        <span className="ml-auto hidden md:flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-blue-200">
          <ShieldCheck size={15} />
          Approval gate enforced
        </span>
      </div>
      {error && (
        <div role="alert" className="error-banner mt-5">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-5 mt-6">
        {items.map((a) => (
          <section className="panel p-6 flex flex-col" key={a.id}>
            <div className="flex justify-between items-start gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="automation-icon">
                  <Zap size={18} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-semibold text-base text-zinc-900 truncate">
                    {a.name}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    {a.topics.length} topics · {a.runCount} runs
                  </p>
                </div>
              </div>
              <ShadcnBadge
                variant={a.enabled ? "secondary" : "outline"}
                className={
                  a.enabled
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : "text-zinc-500"
                }
              >
                {a.enabled ? "Active" : "Paused"}
              </ShadcnBadge>
            </div>
            <p className="text-xs text-zinc-500 mt-4">
              <span className="font-medium text-zinc-700">
                {a.request.selection?.brand?.name ?? "Workspace"}
              </span>{" "}
              →{" "}
              <span>
                {a.request.selection?.channel?.name ??
                  "Destination not selected"}
              </span>
            </p>
            <div className="flex flex-wrap gap-1.5 mt-4">
              {a.topics.slice(0, 3).map((t, i) => (
                <span className="topic-chip" key={i}>
                  {t}
                </span>
              ))}
              {a.topics.length > 3 && (
                <span className="topic-chip">+{a.topics.length - 3} more</span>
              )}
            </div>
            <div className="automation-schedule">
              <Clock3 size={14} className="text-zinc-400" />
              <span>
                Every{" "}
                {a.intervalMinutes >= 60
                  ? `${a.intervalMinutes / 60} hour${a.intervalMinutes === 60 ? "" : "s"}`
                  : `${a.intervalMinutes} minutes`}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-1.5 tabular-nums">
              {a.nextRunAt
                ? `Next run: ${new Date(a.nextRunAt).toLocaleString()}`
                : "Enable schedule to queue next run"}
            </p>
            {a.lastError && (
              <p
                role="alert"
                className="mt-2.5 flex items-center gap-1.5 text-xs text-red-600"
              >
                <AlertCircle size={13} className="shrink-0" />
                {a.lastError.replaceAll("_", " ")}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-4 mt-auto">
              <Button
                secondary
                size="sm"
                disabled={busy === a.id}
                onClick={() =>
                  action(a.id, async () => {
                    keys.current[a.id] ??= crypto.randomUUID();
                    const j = await api<{ id: string }>(
                      `/automations/${a.id}/run`,
                      "POST",
                      {},
                      keys.current[a.id],
                    );
                    delete keys.current[a.id];
                    notify(
                      "Automation run queued. Audio approval is required.",
                    );
                    openJob(j.id);
                  })
                }
              >
                <Play size={13} />
                Run now
              </Button>
              <button
                type="button"
                className="icon-btn"
                title={a.enabled ? "Pause automation" : "Enable automation"}
                aria-label={`${a.enabled ? "Pause" : "Enable"} ${a.name}`}
                disabled={busy === a.id}
                onClick={() =>
                  action(a.id, () =>
                    api(`/automations/${a.id}`, "PUT", {
                      name: a.name,
                      topics: a.topics,
                      intervalMinutes: a.intervalMinutes,
                      enabled: !a.enabled,
                      request: a.request,
                    }),
                  )
                }
              >
                {a.enabled ? <Pause size={16} /> : <Zap size={16} />}
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Edit automation"
                aria-label={`Edit ${a.name}`}
                onClick={() => setEdit(a)}
              >
                <Pencil size={15} />
              </button>
              {a.lastJobId && (
                <button
                  type="button"
                  className="text-link text-xs ml-1"
                  onClick={() => openJob(a.lastJobId!)}
                >
                  Latest job
                  <ArrowUpRight size={13} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn ml-auto text-red-500 hover:bg-red-50 hover:text-red-700"
                title="Delete automation"
                aria-label={`Delete ${a.name}`}
                onClick={() => setConfirmDelete(a)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </section>
        ))}
      </div>
      {!items.length && (
        <div className="panel mt-6">
          <Empty
            title="No automations configured"
            description="Create a topic queue with a repeat interval to generate audio previews automatically."
          >
            <Button onClick={() => setEdit("new")}>
              <Plus size={15} />
              Create automation
            </Button>
          </Empty>
        </div>
      )}
      {edit && (
        <Editor
          brands={brands}
          channels={channels}
          initial={edit}
          settings={settings}
          close={() => setEdit(null)}
          saved={async () => {
            setEdit(null);
            await refresh();
            notify("Automation saved. All runs require audio approval.");
          }}
        />
      )}
      {confirmDelete && (
        <ConfirmModal
          title={`Delete “${confirmDelete.name}”?`}
          description="This removes the scheduled queue. Previously created video jobs remain in your library."
          confirmLabel="Delete automation"
          destructive
          busy={busy === confirmDelete.id}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => {
            const target = confirmDelete;
            void action(target.id, async () => {
              await api(`/automations/${target.id}`, "DELETE");
              setConfirmDelete(null);
              notify("Automation deleted.");
            });
          }}
        />
      )}
    </>
  );
}

function Editor({
  brands,
  channels,
  initial,
  settings,
  close,
  saved,
}: {
  brands: BrandProfile[];
  channels: YoutubeChannel[];
  initial: Automation | "new";
  settings: Settings;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const existing = initial === "new" ? null : initial;
  const [name, setName] = useState(existing?.name ?? ""),
    [topics, setTopics] = useState(existing?.topics.join("\n") ?? ""),
    [interval, setInterval] = useState(existing?.intervalMinutes ?? 1440),
    [enabled, setEnabled] = useState(existing?.enabled ?? false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [request, setRequest] = useState(existing?.request ?? settings);

  return (
    <Modal
      title={existing ? "Edit automation" : "Create automation"}
      subtitle="Configure a recurring topic queue with human voice approval."
      close={close}
    >
      <form
        className="p-6 space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api(
              existing ? `/automations/${existing.id}` : "/automations",
              existing ? "PUT" : "POST",
              {
                name,
                topics: topics
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
                intervalMinutes: interval,
                enabled,
                request,
              },
            );
            await saved();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <ResourceFields value={request} onChange={setRequest} />
        <SelectionFields
          workspaceConfig={settings.config}
          value={request}
          onChange={setRequest}
          brands={brands}
          channels={channels}
        />
        <Field label="Automation name">
          <Input
            required
            className="bg-white"
            maxLength={80}
            placeholder="Backend concepts series"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field
          label="Topics"
          hint="One topic per line. Topics rotate in sequence."
        >
          <Textarea
            required
            rows={5}
            className="bg-white"
            placeholder={"How Redis Caching Works\nHow HTTP Works"}
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
          />
        </Field>
        <Field label="Run every">
          <select
            className="studio-select"
            value={interval}
            onChange={(e) => setInterval(+e.target.value)}
          >
            {[
              [15, "15 minutes"],
              [60, "1 hour"],
              [360, "6 hours"],
              [1440, "24 hours"],
              [10080, "7 days"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <label className="toggle-row">
          <span>Enable scheduled runs</span>
          <input
            type="checkbox"
            className="studio-switch"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
        </label>
        <div className="info-note">
          <ShieldCheck size={17} />
          <p>
            Uses saved providers: {request.storyboardProvider} scripts +{" "}
            {request.speechProvider} voice.{" "}
            {request.storyboardProvider !== "mock" ||
            request.speechProvider !== "mock"
              ? "Live runs use API credits. "
              : ""}
            Each run stops for audio approval. Enabling schedules the first run
            one interval from save time.
          </p>
        </div>
        {error && (
          <div role="alert" className="error-banner">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <div className="flex justify-end gap-2.5 border-t border-zinc-100 pt-4">
          <Button type="button" secondary onClick={close}>
            Cancel
          </Button>
          <Button busy={busy}>Save automation</Button>
        </div>
      </form>
    </Modal>
  );
}
