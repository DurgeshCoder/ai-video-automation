import { useEffect, useState } from "react";
import { KeyRound, Music2, Video, Database, Upload, Plus } from "lucide-react";
import {
  api,
  media,
  uploadMusic,
  type ProviderAccount,
  type MediaAsset,
} from "../api";
import { Button, Field, ConfirmModal } from "../ui";
import { Input } from "../components/ui/input";
import { useStudio } from "../store/studio";
export interface Connection {
  id: string;
  name: string;
  channelId: string;
  channelProfileId: string;
}
export default function Resources() {
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]),
    [assets, setAssets] = useState<MediaAsset[]>([]),
    [connections, setConnections] = useState<Connection[]>([]),
    [storage, setStorage] = useState<{ driver: string; ready: boolean }>(),
    [configured, setConfigured] = useState(false),
    [publishing, setPublishing] = useState(false),
    [provider, setProvider] = useState<"openai" | "elevenlabs">("openai"),
    [name, setName] = useState(""),
    [key, setKey] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [trackName, setTrackName] = useState(""),
    [credit, setCredit] = useState(""),
    [licensed, setLicensed] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [audio, setAudio] = useState(""),
    [disconnect, setDisconnect] = useState<Connection | null>(null);
  const notify = useStudio((s) => s.notify);
  async function load() {
    const [a, m, y, s] = await Promise.all([
      api<{ items: ProviderAccount[] }>("/provider-accounts"),
      api<{ items: MediaAsset[] }>("/media"),
      api<{
        items: Connection[];
        configured: boolean;
        publishingEnabled: boolean;
      }>("/youtube/connections"),
      api<{ driver: string; ready: boolean }>("/storage"),
    ]);
    setAccounts(a.items);
    setAssets(m.items);
    setConnections(y.items);
    setConfigured(y.configured);
    setPublishing(y.publishingEnabled);
    setStorage(s);
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio);
    },
    [audio],
  );
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      await useStudio.getState().refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="page-heading">
        <div>
          <p className="eyebrow">WORKSPACE RESOURCES</p>
          <h1>Accounts, media & publishing</h1>
          <p>
            Choose the right account, soundtrack and destination for every
            video.
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      <section className="panel p-6">
        <h2 className="flex gap-2 font-semibold">
          <Database size={19} />
          Private object storage
        </h2>
        <p className="mt-2 text-sm">
          {storage?.driver === "minio" ? "MinIO" : "Local storage"} ·{" "}
          {storage?.ready
            ? "Connected — private bucket"
            : "Unavailable or not configured"}
        </p>
        <p className="text-xs text-zinc-500 mt-2">
          Generated videos, previews, project files, logos and music are stored
          privately. Rendering keeps local working files.
        </p>
      </section>
      <section className="panel p-6 space-y-4">
        <h2 className="flex gap-2 font-semibold">
          <KeyRound size={19} />
          Provider accounts
        </h2>
        <p className="text-sm text-zinc-500">
          Keys are encrypted on the server and never returned. Add a new account
          to rotate a key; archive the old one. Existing jobs keep their
          selected account.
        </p>
        <form
          className="grid md:grid-cols-4 gap-3 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api("/provider-accounts", "POST", {
                provider,
                name,
                apiKey: key,
              });
              setKey("");
              setName("");
              notify("Provider account saved.");
            });
          }}
        >
          <Field label="Provider">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as typeof provider)}
            >
              <option value="openai">OpenAI</option>
              <option value="elevenlabs">ElevenLabs</option>
            </select>
          </Field>
          <Field label="Account name">
            <Input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Main workspace"
            />
          </Field>
          <Field label="API key">
            <Input
              required
              type="password"
              autoComplete="off"
              minLength={10}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Paste secret key"
            />
          </Field>
          <Button busy={busy} type="submit">
            <Plus size={15} />
            Add account
          </Button>
        </form>
        <div className="space-y-2">
          {accounts.map((a) => (
            <div
              key={a.id}
              className="flex justify-between items-center border-t pt-3 gap-3"
            >
              <div>
                <strong className="text-sm">{a.name}</strong>
                <p className="text-xs text-zinc-500">
                  {a.provider} · {a.archived ? "Archived" : "Available"} ·
                  encrypted key
                </p>
              </div>
              <Button
                secondary
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    api("/provider-accounts/" + a.id, "PATCH", {
                      archived: !a.archived,
                    }),
                  )
                }
              >
                {a.archived ? "Restore" : "Archive"}
              </Button>
            </div>
          ))}
        </div>
      </section>
      <section className="panel p-6 space-y-4">
        <h2 className="flex gap-2 font-semibold">
          <Music2 size={19} />
          Music library
        </h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!file || !licensed) return;
            void run(async () => {
              await uploadMusic(file, trackName || file.name, credit);
              setFile(null);
              setTrackName("");
              setCredit("");
              setLicensed(false);
              notify("Music uploaded.");
            });
          }}
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Audio file (max 30 MB, 30 minutes)">
              <Input
                type="file"
                accept="audio/*"
                required
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  if (f) setTrackName(f.name);
                }}
              />
            </Field>
            <Field label="Track name">
              <Input
                required
                maxLength={100}
                value={trackName}
                onChange={(e) => setTrackName(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Required attribution / music credit">
            <Input
              maxLength={1500}
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              placeholder="Paste the Audio Library attribution, if required"
            />
          </Field>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              required
              checked={licensed}
              onChange={(e) => setLicensed(e.target.checked)}
            />
            I have the rights to use this music in my videos.
          </label>
          <Button
            type="submit"
            busy={busy}
            disabled={!file || !licensed || !storage?.ready}
          >
            <Upload size={15} />
            Upload music
          </Button>
        </form>
        {audio && <audio src={audio} controls className="w-full" />}
        {assets
          .filter((a) => a.kind === "music")
          .map((a) => (
            <div
              key={a.id}
              className="flex justify-between items-center gap-3 border-t pt-3"
            >
              <div>
                <strong>{a.name}</strong>
                <p className="text-xs text-zinc-500">
                  {Math.round(a.duration || 0)}s ·{" "}
                  {(a.bytes / 1024 / 1024).toFixed(1)} MB{" "}
                  {a.archived ? "· Archived" : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  secondary
                  onClick={() =>
                    void run(async () =>
                      setAudio(await media("/v1/media/" + a.id + "/content")),
                    )
                  }
                >
                  Listen
                </Button>
                <Button
                  secondary
                  onClick={() =>
                    void run(() =>
                      api("/media/" + a.id, "PATCH", { archived: !a.archived }),
                    )
                  }
                >
                  {a.archived ? "Restore" : "Archive"}
                </Button>
              </div>
            </div>
          ))}
      </section>
      <section className="panel p-6 space-y-4">
        <h2 className="flex gap-2 font-semibold">
          <Video size={19} />
          YouTube channels
        </h2>
        <p className="text-sm text-zinc-500">
          Connect with Google to verify your upload destination. Every video
          requires separate metadata and publishing approval.
        </p>
        {!configured && (
          <p className="text-sm">
            Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env. Register
            Web OAuth redirect:{" "}
            <code>http://localhost:3000/oauth/youtube/callback</code>. Enable
            YouTube Data API v3 and add your Google account as a test user.
          </p>
        )}
        <p className="text-sm">
          Publishing:{" "}
          {publishing
            ? "enabled with per-video approval"
            : "disabled — set ALLOW_YOUTUBE_PUBLISHING=true when ready"}
        </p>
        <Button
          disabled={!configured || busy}
          onClick={() =>
            void run(async () => {
              const r = await api<{ url: string }>(
                "/youtube/connect",
                "POST",
                {},
              );
              window.location.assign(r.url);
            })
          }
        >
          Connect YouTube with Google
        </Button>
        {connections.map((c) => (
          <div
            key={c.id}
            className="flex justify-between items-center border-t pt-3 gap-3"
          >
            <div>
              <strong>{c.name}</strong>
              <p className="text-xs text-zinc-500">
                {c.channelId} · OAuth connected
              </p>
            </div>
            <Button secondary onClick={() => setDisconnect(c)}>
              Disconnect
            </Button>
          </div>
        ))}
        {disconnect && (
          <ConfirmModal
            title="Disconnect this channel?"
            description="This removes stored authorization from this workspace. Existing YouTube videos stay online. You can also revoke access in your Google account."
            confirmLabel="Disconnect"
            busy={busy}
            onCancel={() => setDisconnect(null)}
            onConfirm={() =>
              void run(async () => {
                await api("/youtube/connections/" + disconnect.id, "DELETE");
                setDisconnect(null);
              })
            }
          />
        )}
      </section>
    </div>
  );
}
