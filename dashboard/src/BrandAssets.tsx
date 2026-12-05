import React, { useEffect, useState, useRef } from "react";
import { Upload, Trash2, RotateCcw, AlertCircle, Palette } from "lucide-react";
import { media, uploadLogo } from "./api";
import { Button } from "./ui";
import { defaultConfig, type VideoConfig } from "../../src/domain/config";

export function BrandLogo({
  path,
  fallback,
  className = "",
}: {
  path?: string;
  fallback: string;
  className?: string;
}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    setSrc("");
    let live = true,
      url = "";
    if (path?.match(/^uploads\/[a-f0-9]{64}\.png$/))
      void media(`/v1/assets/logos/${path.slice(8)}`)
        .then((value) => {
          url = value;
          if (live) setSrc(value);
          else URL.revokeObjectURL(value);
        })
        .catch(() => {});
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return src ? (
    <img
      className={`brand-logo-image ${className}`}
      src={src}
      alt="Brand logo"
    />
  ) : (
    <span className={className}>{fallback}</span>
  );
}

export function LogoEditor({
  config,
  change,
  onBusy,
}: {
  config: VideoConfig;
  change: (path: string | undefined) => void;
  onBusy: (value: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="logo-editor">
      <div className="logo-upload-preview">
        <BrandLogo
          path={config.brand.logo}
          fallback={config.brand.logoText || "Logo"}
        />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="font-semibold text-sm text-zinc-900">Brand logo</h3>
        <p className="text-xs text-zinc-500 mt-1 mb-3">
          PNG, JPG, or WebP up to 5 MB. Transparent PNG is recommended.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            secondary
            size="sm"
            busy={busy}
            onClick={() => input.current?.click()}
          >
            <Upload size={14} />
            {config.brand.logo ? "Replace logo" : "Upload logo"}
          </Button>
          {config.brand.logo && (
            <Button
              type="button"
              secondary
              size="sm"
              disabled={busy}
              onClick={() => {
                change(undefined);
                setError("");
              }}
            >
              <Trash2 size={14} />
              Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          aria-label="Upload brand logo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setError("");
            if (
              !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
              file.size > 5 * 1024 * 1024
            ) {
              setError("Choose a PNG, JPG, or WebP image under 5 MB.");
              return;
            }
            setBusy(true);
            onBusy(true);
            try {
              const result = await uploadLogo(file);
              change(result.path);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
              onBusy(false);
            }
          }}
        />
        <p className="text-xs text-zinc-500 mt-2.5">
          {config.brand.logo
            ? "Logo staged. Save changes to persist it."
            : "Using text fallback when no image logo is uploaded."}
        </p>
        {error && (
          <p
            role="alert"
            className="mt-2 flex items-center gap-1.5 text-xs text-red-600"
          >
            <AlertCircle size={13} className="shrink-0" />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function ColorInput({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  return (
    <label className="field">
      <span>{name}</span>
      <div className="color-control">
        <input
          aria-label={`${name} color`}
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          aria-label={`${name} hex`}
          value={hex}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => {
            setHex(e.target.value);
            if (/^#[0-9a-f]{6}$/i.test(e.target.value))
              onChange(e.target.value);
          }}
          onBlur={() => setHex(value)}
        />
      </div>
    </label>
  );
}

export function ThemeEditor({
  theme,
  onChange,
}: {
  theme: VideoConfig["theme"];
  onChange: (v: VideoConfig["theme"]) => void;
}) {
  const [expanded, setExpanded] = useState(false),
    [previous, setPrevious] = useState<VideoConfig["theme"] | null>(null);
  const labels: Record<keyof VideoConfig["theme"], string> = {
    accent: "Accent",
    background: "Background",
    text: "Text",
    secondary: "Secondary",
    surface: "Surface",
    muted: "Muted text",
    surfaceRaised: "Raised surface",
    border: "Border",
    onAccent: "Text on accent",
    glow: "Glow",
    keyword: "Code keywords",
    number: "Code numbers",
  };
  const keys = Object.keys(labels) as (keyof typeof theme)[];
  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="section-title">
            <Palette size={17} className="text-zinc-500" />
            Video color palette
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Applies to rendered video scenes, captions, and overlays.
          </p>
        </div>
        <Button
          type="button"
          secondary
          size="sm"
          onClick={() => {
            setPrevious({ ...theme });
            onChange({ ...defaultConfig.theme });
          }}
        >
          <RotateCcw size={13} />
          Reset colors
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-5">
        {keys.slice(0, expanded ? keys.length : 6).map((key) => (
          <ColorInput
            key={key}
            name={labels[key]}
            value={theme[key]}
            onChange={(v) => onChange({ ...theme, [key]: v })}
          />
        ))}
      </div>
      <div className="flex flex-wrap justify-between gap-3 mt-4 pt-3 border-t border-zinc-100">
        <button
          type="button"
          className="text-link text-xs"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show primary 6 colors" : "Show all 12 theme colors"}
        </button>
        {previous && (
          <button
            type="button"
            className="text-link text-xs"
            onClick={() => {
              onChange(previous);
              setPrevious(null);
            }}
          >
            Undo color reset
          </button>
        )}
      </div>
    </section>
  );
}
