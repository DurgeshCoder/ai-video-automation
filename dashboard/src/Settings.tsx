import { BrandLogo, LogoEditor, ThemeEditor } from "./BrandAssets";
import React, { useEffect, useState } from "react";
import {
  Save,
  Palette,
  Subtitles,
  Code2,
  Sparkles,
  SlidersHorizontal,
  AlertCircle,
} from "lucide-react";
import { api, type Settings as SettingsType, type Integrations } from "./api";
import { Button, Field, Art } from "./ui";
import { Badge as ShadcnBadge } from "./components/ui/badge";
import { Input } from "./components/ui/input";
import { Textarea } from "./components/ui/textarea";
import { defaultConfig, VideoConfigSchema } from "../../src/domain/config";

export function Settings({
  value,
  onSave,
  notify,
  tab = "brand",
  persist,
  heading,
  onDiscard,
}: {
  value: SettingsType;
  onSave: (v: SettingsType) => void;
  notify: (s: string) => void;
  tab?: string;
  persist?: (value: SettingsType) => Promise<SettingsType>;
  heading?: { eyebrow: string; title: string; description: string };
  onDiscard?: () => void;
}) {
  const [draft, setDraft] = useState(value),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [advanced, setAdvanced] = useState(false),
    [raw, setRaw] = useState(""),
    [uploading, setUploading] = useState(false);
  useEffect(() => setDraft(value), [value]);
  const config = VideoConfigSchema.parse(draft.config ?? defaultConfig);

  function change(section: string, key: string, v: unknown) {
    setDraft((d) => ({
      ...d,
      config: {
        ...(d.config ?? defaultConfig),
        [section]: {
          ...(d.config ?? defaultConfig)[section as keyof typeof defaultConfig],
          [key]: v,
        },
      },
    }));
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const result = persist
        ? await persist(draft)
        : await api<SettingsType>("/settings", "PUT", draft);
      onSave(result);
      notify(
        persist
          ? "Brand profile saved. Existing jobs are unchanged."
          : "Workspace defaults saved. Existing videos are unchanged.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const pageHeading = heading ?? {
    eyebrow: tab === "templates" ? "SCENE LAYOUTS" : "WORKSPACE DEFAULTS",
    title:
      tab === "templates"
        ? "Scene template defaults"
        : "Default brand identity",
    description:
      tab === "templates"
        ? "Select preferred layout variants for each scene family."
        : "Set default branding, captions, and visual configuration for new videos.",
  };

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{pageHeading.eyebrow}</p>
          <h1>{pageHeading.title}</h1>
          <p>{pageHeading.description}</p>
        </div>
        <div className="flex gap-2.5">
          <Button
            secondary
            disabled={uploading || busy}
            onClick={() => {
              setDraft(value);
              setError("");
              onDiscard?.();
              notify("Unsaved changes discarded.");
            }}
          >
            Discard changes
          </Button>
          <Button onClick={save} busy={busy} disabled={uploading}>
            <Save size={15} />
            Save changes
          </Button>
        </div>
      </div>
      {error && (
        <div role="alert" className="error-banner mb-6">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {tab !== "templates" && (
        <div className="settings-grid">
          <div className="space-y-5">
            <section className="panel p-6">
              <h2 className="section-title">
                <Palette size={17} className="text-zinc-500" />
                Channel identity
              </h2>
              <LogoEditor
                config={config}
                change={(path) => change("brand", "logo", path)}
                onBusy={setUploading}
              />
              <div className="form-grid mt-6">
                <Field label="Channel name">
                  <Input
                    className="bg-white"
                    value={config.brand.channelName ?? draft.generation.channel}
                    maxLength={48}
                    onChange={(e) => {
                      change("brand", "channelName", e.target.value);
                      setDraft((d) => ({
                        ...d,
                        generation: {
                          ...d.generation,
                          channel: e.target.value,
                        },
                      }));
                    }}
                  />
                </Field>
                <Field label="Logo monogram (fallback)">
                  <Input
                    className="bg-white"
                    value={config.brand.logoText}
                    maxLength={6}
                    onChange={(e) =>
                      change("brand", "logoText", e.target.value)
                    }
                  />
                </Field>
                <Field label="Header label">
                  <Input
                    className="bg-white"
                    value={config.brand.headerLabel}
                    maxLength={48}
                    onChange={(e) =>
                      change("brand", "headerLabel", e.target.value)
                    }
                  />
                </Field>
                <Field label="Font family">
                  <select
                    className="studio-select"
                    value={config.brand.fontFamily}
                    onChange={(e) =>
                      change("brand", "fontFamily", e.target.value)
                    }
                  >
                    {[
                      "Noto Sans",
                      "Arial",
                      "Verdana",
                      "Georgia",
                      "Trebuchet MS",
                      "DejaVu Sans",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
              </div>
            </section>
            <ThemeEditor
              theme={config.theme}
              onChange={(theme) =>
                setDraft((d) => ({
                  ...d,
                  config: { ...(d.config ?? defaultConfig), theme },
                }))
              }
            />
            <section className="panel p-6">
              <h2 className="section-title">
                <Subtitles size={17} className="text-zinc-500" />
                Captions & motion
              </h2>
              <div className="form-grid mt-5">
                <Field label="Caption style">
                  <select
                    className="studio-select"
                    value={config.captions.style}
                    onChange={(e) =>
                      change("captions", "style", e.target.value)
                    }
                  >
                    <option value="boxed">Boxed subtitles</option>
                    <option value="plain">Plain subtitles</option>
                  </select>
                </Field>
                <Field label="Words per group">
                  <Input
                    type="number"
                    className="bg-white tabular-nums"
                    min={1}
                    max={5}
                    value={config.captions.wordsPerGroup}
                    onChange={(e) =>
                      change("captions", "wordsPerGroup", +e.target.value)
                    }
                  />
                </Field>
                <Field label="Caption size (px)">
                  <Input
                    type="number"
                    className="bg-white tabular-nums"
                    min={28}
                    max={46}
                    value={config.captions.fontSize}
                    onChange={(e) =>
                      change("captions", "fontSize", +e.target.value)
                    }
                  />
                </Field>
                <Field label="Scene transition">
                  <select
                    className="studio-select"
                    value={config.motion.transition}
                    onChange={(e) =>
                      change("motion", "transition", e.target.value)
                    }
                  >
                    {["slide", "fade", "none"].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Diagram animation">
                  <select
                    className="studio-select"
                    value={config.motion.diagramStyle}
                    onChange={(e) =>
                      change("motion", "diagramStyle", e.target.value)
                    }
                  >
                    <option value="focus">Focus · progressive flow</option>
                    <option value="classic">Classic · original motion</option>
                  </select>
                </Field>
                <Field label="Scene end pause (frames)">
                  <Input
                    type="number"
                    className="bg-white tabular-nums"
                    min={4}
                    max={30}
                    value={config.motion.scenePaddingFrames}
                    onChange={(e) =>
                      change("motion", "scenePaddingFrames", +e.target.value)
                    }
                  />
                </Field>
              </div>
              <div className="mt-5 divide-y divide-zinc-100 border-t border-zinc-100 pt-2">
                {[
                  [
                    "Show captions",
                    config.captions.enabled,
                    () =>
                      change("captions", "enabled", !config.captions.enabled),
                  ],
                  [
                    "Highlight active spoken word",
                    config.captions.highlightActiveWord,
                    () =>
                      change(
                        "captions",
                        "highlightActiveWord",
                        !config.captions.highlightActiveWord,
                      ),
                  ],
                  [
                    "Enable scene animations",
                    config.motion.enabled,
                    () => change("motion", "enabled", !config.motion.enabled),
                  ],
                ].map(([label, checked, fn]) => (
                  <label key={String(label)} className="toggle-row py-2.5">
                    <span>{String(label)}</span>
                    <input
                      type="checkbox"
                      className="studio-switch"
                      checked={Boolean(checked)}
                      onChange={fn as () => void}
                    />
                  </label>
                ))}
              </div>
            </section>
            <section className="panel p-6">
              <h2 className="section-title">
                <SlidersHorizontal size={17} className="text-zinc-500" />
                Visible layout elements
              </h2>
              <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2 mt-5">
                {Object.entries(config.layout)
                  .filter(([, v]) => typeof v === "boolean")
                  .map(([k, v]) => (
                    <label className="toggle-row" key={k}>
                      <span>
                        {k
                          .replace(/^show/, "")
                          .replace(/([A-Z])/g, " $1")
                          .trim()}
                      </span>
                      <input
                        type="checkbox"
                        className="studio-switch"
                        checked={Boolean(v)}
                        onChange={(e) => change("layout", k, e.target.checked)}
                      />
                    </label>
                  ))}
              </div>
            </section>
          </div>
          <aside className="lg:sticky lg:top-20">
            <div
              className="brand-preview"
              style={
                {
                  background: config.theme.background,
                  color: config.theme.text,
                  fontFamily: config.brand.fontFamily,
                  "--preview-accent": config.theme.accent,
                } as React.CSSProperties
              }
            >
              {config.layout.showLogo ||
              config.layout.showChannelName ||
              config.layout.showHeaderLabel ? (
                <div className="preview-channel">
                  {config.layout.showLogo && (
                    <span
                      style={{
                        background: config.theme.accent,
                        color: config.theme.onAccent ?? config.theme.background,
                      }}
                    >
                      <BrandLogo
                        path={config.brand.logo}
                        fallback={config.brand.logoText}
                      />
                    </span>
                  )}
                  <div className="min-w-0">
                    {config.layout.showChannelName && (
                      <div className="truncate">
                        {config.brand.channelName ?? draft.generation.channel}
                      </div>
                    )}
                    {config.layout.showHeaderLabel &&
                      config.brand.headerLabel && (
                        <div
                          className="text-[9px] uppercase tracking-wider opacity-70 truncate"
                          style={{ color: config.theme.muted }}
                        >
                          {config.brand.headerLabel}
                        </div>
                      )}
                  </div>
                </div>
              ) : (
                <div className="h-7" />
              )}
              <div className="preview-copy">
                <p style={{ color: config.theme.accent }}>
                  EXPLANATION PREVIEW
                </p>
                <h2>
                  Clear concepts.
                  <br />
                  <em style={{ color: config.theme.accent }}>
                    Consistent brand.
                  </em>
                </h2>
              </div>
              <Art />
              {config.captions.enabled ? (
                <div
                  className="preview-caption"
                  style={
                    config.captions.style === "boxed"
                      ? {
                          background: config.theme.surface,
                          border: `1px solid ${config.theme.border}`,
                        }
                      : undefined
                  }
                >
                  One idea.{" "}
                  <span style={{ color: config.theme.accent }}>
                    Clear delivery.
                  </span>
                </div>
              ) : (
                <div className="h-7" />
              )}
            </div>
            <p className="mt-3 text-center text-xs text-zinc-500">
              Live visual preview · final frames use storyboard content
            </p>
            <div className="info-note mt-5">
              <Sparkles size={17} />
              <p>
                Settings are snapshotted per job so existing renders remain
                reproducible.
              </p>
            </div>
          </aside>
        </div>
      )}
      {tab === "templates" && (
        <>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
            {Object.entries(config.templates).map(([key, val]) => {
              const opts: Record<string, string[]> = {
                hero: ["orbit", "minimal"],
                diagram: ["triangle", "row"],
                code: ["editor", "minimal"],
                text: ["cards", "list", "pipeline"],
                quiz: ["cards", "compact"],
                comparison: ["table", "cards", "spotlight"],
                features: ["cards", "list"],
              };
              const descriptions: Record<string, string> = {
                hero: "Opening hook and closing CTA scenes.",
                diagram: "Node and packet architecture explanations.",
                code: "Syntax-highlighted technical walkthroughs.",
                text: "Structured takeaway points and definitions.",
                quiz: "Timed question, countdown, and answer reveal.",
                comparison: "Side-by-side technology tradeoffs.",
                features: "Key highlights and benefit breakdowns.",
              };
              return (
                <section className="panel overflow-hidden" key={key}>
                  <div className="template-art">
                    <Art kind={key} />
                    <span>{key === "hero" ? "Hook & outro" : key}</span>
                  </div>
                  <div className="p-5">
                    <h2 className="font-semibold text-[15px] capitalize text-zinc-900">
                      {key === "hero" ? "Title & outro" : `${key} scene`}
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1 mb-4">
                      {descriptions[key] ??
                        "JSON-driven layout variant for this scene type."}
                    </p>
                    <Field label="Default variant">
                      <select
                        className="studio-select"
                        value={val}
                        onChange={(e) =>
                          change("templates", key, e.target.value)
                        }
                      >
                        {opts[key].map((o) => (
                          <option value={o} key={o}>
                            {o[0].toUpperCase() + o.slice(1)}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </section>
              );
            })}
          </div>
          <p className="text-xs text-zinc-500 mt-5">
            Seven layout families cover all eight scene types. Storyboards
            select which scene types appear in each video.
          </p>
        </>
      )}
      <section className="panel p-5 mt-6">
        <button
          type="button"
          className="flex w-full items-center justify-between text-left font-semibold text-sm text-zinc-900"
          onClick={() => {
            setAdvanced(!advanced);
            setRaw(JSON.stringify(config, null, 2));
          }}
        >
          <span className="flex items-center gap-2">
            <Code2 size={17} className="text-zinc-500" />
            Advanced configuration JSON
          </span>
          <span className="text-xs font-medium text-blue-600">
            {advanced ? "Hide" : "Expand"}
          </span>
        </button>
        {advanced && (
          <div className="mt-4 space-y-3">
            <Textarea
              aria-label="Advanced configuration JSON"
              className="font-mono text-xs h-72 bg-zinc-50"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-zinc-500">
                Edit full schema tokens and apply to the form before saving.
              </p>
              <Button
                secondary
                size="sm"
                onClick={() => {
                  try {
                    const parsed = VideoConfigSchema.parse(JSON.parse(raw));
                    setDraft((d) => ({ ...d, config: parsed }));
                    setAdvanced(false);
                    setError("");
                  } catch {
                    setError(
                      "Configuration must match the supported schema. Check fields and values.",
                    );
                  }
                }}
              >
                Apply JSON to form
              </Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

export function IntegrationsPage({
  value,
  settings,
  onSave,
  notify,
}: {
  value: Integrations;
  settings: SettingsType;
  onSave: (v: SettingsType) => void;
  notify: (s: string) => void;
}) {
  const [draft, setDraft] = useState(settings),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => setDraft(settings), [settings]);
  const speech = draft.speechOptions ?? {};
  const set = (key: string, v: unknown) =>
    setDraft((d) => ({
      ...d,
      speechOptions: { ...d.speechOptions, [key]: v || undefined },
    }));

  async function save() {
    setBusy(true);
    try {
      const result = await api<SettingsType>("/settings", "PUT", draft);
      onSave(result);
      notify("Provider defaults saved.");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PROVIDERS & ENGINE</p>
          <h1>Integrations</h1>
          <p>
            Configure default storyboard and voice providers and inspect server
            readiness.
          </p>
        </div>
        <Button busy={busy} onClick={save}>
          <Save size={15} />
          Save defaults
        </Button>
      </div>
      {error && (
        <div role="alert" className="error-banner mb-6">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <div className="info-note mb-6">
        <SlidersHorizontal size={17} />
        <p>
          {value.liveEnabled
            ? "Live providers are enabled (ALLOW_LIVE_PROVIDERS=true). Live jobs and enabled live automations consume provider credits."
            : "Live providers are disabled on this server. Set ALLOW_LIVE_PROVIDERS=true in .env and recreate services to enable live generation."}{" "}
          Provider API keys remain environment-only.
        </p>
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="panel p-6">
          <div className="flex justify-between items-start">
            <div className="provider-icon">
              <Sparkles size={19} />
            </div>
            <ShadcnBadge
              variant={value.openai.configured ? "secondary" : "outline"}
              className={
                value.openai.configured
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "text-zinc-500"
              }
            >
              {value.openai.configured ? "Key configured" : "Key missing"}
            </ShadcnBadge>
          </div>
          <h2 className="text-lg font-semibold mt-4 text-zinc-950">OpenAI</h2>
          <p className="text-xs text-zinc-500 mt-1 mb-5">
            Structured Responses API storyboards and SEO metadata.
          </p>
          <div className="space-y-4">
            <Field label="Default storyboard provider">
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
                <option value="mock">Mock · no API credits</option>
                <option value="openai">OpenAI · uses API credits</option>
              </select>
            </Field>
            <Field
              label="Model ID"
              hint="Leave empty to use the server environment OPENAI_MODEL."
            >
              <Input
                className="bg-white"
                value={draft.openaiModel ?? ""}
                placeholder={
                  value.openai.model || "Server model not configured"
                }
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    openaiModel: e.target.value || undefined,
                  }))
                }
              />
            </Field>
          </div>
        </section>
        <section className="panel p-6">
          <div className="flex justify-between items-start">
            <div className="provider-icon">EL</div>
            <ShadcnBadge
              variant={value.elevenlabs.configured ? "secondary" : "outline"}
              className={
                value.elevenlabs.configured
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "text-zinc-500"
              }
            >
              {value.elevenlabs.configured ? "Key configured" : "Key missing"}
            </ShadcnBadge>
          </div>
          <h2 className="text-lg font-semibold mt-4 text-zinc-950">
            ElevenLabs
          </h2>
          <p className="text-xs text-zinc-500 mt-1 mb-5">
            Narration synthesis with word-level timestamp alignment.
          </p>
          <div className="form-grid">
            <Field label="Default speech provider">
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
                <option value="mock">Mock · no API credits</option>
                <option value="elevenlabs">ElevenLabs · live voice</option>
              </select>
            </Field>
            <Field label="Model ID">
              <Input
                className="bg-white"
                placeholder={value.elevenlabs.model}
                value={speech.modelId ?? ""}
                onChange={(e) => set("modelId", e.target.value)}
              />
            </Field>
            <Field label="Voice ID">
              <Input
                className="bg-white"
                placeholder={value.elevenlabs.voiceId || "Set a voice ID"}
                value={speech.voiceId ?? ""}
                onChange={(e) => set("voiceId", e.target.value)}
              />
            </Field>
            {(["stability", "similarity", "style"] as const).map((k) => (
              <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                <Input
                  type="number"
                  className="bg-white tabular-nums"
                  min="0"
                  max="1"
                  step="0.05"
                  placeholder="Server default"
                  value={speech[k] ?? ""}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      speechOptions: {
                        ...d.speechOptions,
                        [k]:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      },
                    }))
                  }
                />
              </Field>
            ))}
          </div>
        </section>
      </div>
      <h2 className="section-title mt-9 mb-4">Planned integrations</h2>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          ["Telegram", "Preview review notifications"],
          ["Cloudflare R2", "Remote artifact storage"],
        ].map(([name, desc]) => (
          <div className="panel p-5" key={name}>
            <ShadcnBadge variant="outline" className="text-zinc-500">
              Not integrated
            </ShadcnBadge>
            <h3 className="font-semibold text-sm text-zinc-900 mt-3">{name}</h3>
            <p className="text-xs text-zinc-500 mt-1">{desc}</p>
          </div>
        ))}
      </div>
    </>
  );
}
