import { useStudio } from "../store/studio";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  type Settings,
  type ProviderAccount,
  type MediaAsset,
} from "../api";
import { Field } from "../ui";
export default function ResourceFields({
  value,
  onChange,
}: {
  value: Settings;
  onChange: (value: Settings) => void;
}) {
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]),
    [music, setMusic] = useState<MediaAsset[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      api<{ items: ProviderAccount[] }>("/provider-accounts"),
      api<{ items: MediaAsset[] }>("/media"),
    ])
      .then(([a, m]) => {
        if (active) {
          setAccounts(a.items);
          setMusic(m.items.filter((i) => i.kind === "music"));
        }
      })
      .catch(() => {
        if (active)
          setError(
            "Account and music lists unavailable. Refresh before selecting resources.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="panel p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold">Accounts & background music</h3>
        <Link
          onClick={() => useStudio.getState().patch({ creating: false })}
          to="/resources"
          className="text-link text-xs"
        >
          Manage resources
        </Link>
      </div>
      {error && (
        <p role="alert" className="text-red-500 text-sm">
          {error}
        </p>
      )}
      <div className="grid sm:grid-cols-2 gap-4">
        {(["openai", "elevenlabs"] as const).map((provider) => {
          const field =
              provider === "openai" ? "openaiAccountId" : "elevenlabsAccountId",
            selected = value[field];
          return (
            <Field
              key={provider}
              label={
                provider === "openai" ? "OpenAI account" : "ElevenLabs account"
              }
            >
              <select
                value={selected || ""}
                onChange={(e) =>
                  onChange({
                    ...value,
                    [field]: e.target.value || undefined,
                    ...(e.target.value
                      ? provider === "openai"
                        ? { storyboardProvider: "openai" }
                        : { speechProvider: "elevenlabs" }
                      : {}),
                  })
                }
              >
                <option value="">Server environment key</option>
                {selected && !accounts.some((a) => a.id === selected) && (
                  <option value={selected}>Unavailable account</option>
                )}
                {accounts
                  .filter(
                    (a) =>
                      a.provider === provider &&
                      (!a.archived || a.id === selected),
                  )
                  .map((a) => (
                    <option key={a.id} value={a.id} disabled={a.archived}>
                      {a.name}
                      {a.archived ? " (archived)" : ""}
                    </option>
                  ))}
              </select>
            </Field>
          );
        })}
      </div>
      <Field label="Background music">
        <select
          value={value.music?.assetId || ""}
          onChange={(e) =>
            onChange({
              ...value,
              music: e.target.value
                ? {
                    assetId: e.target.value,
                    volume: value.music?.volume ?? 0.12,
                    ducking: value.music?.ducking ?? true,
                  }
                : undefined,
            })
          }
        >
          <option value="">No background music</option>
          {value.music && !music.some((m) => m.id === value.music?.assetId) && (
            <option value={value.music.assetId}>Unavailable track</option>
          )}
          {music
            .filter((m) => !m.archived || m.id === value.music?.assetId)
            .map((m) => (
              <option key={m.id} value={m.id} disabled={m.archived}>
                {m.name} · {Math.round(m.duration || 0)}s
                {m.archived ? " (archived)" : ""}
              </option>
            ))}
        </select>
      </Field>
      {value.music && (
        <>
          <Field
            label={`Music volume: ${Math.round(value.music.volume * 100)}%`}
          >
            <input
              type="range"
              min="1"
              max="50"
              value={value.music.volume * 100}
              onChange={(e) =>
                onChange({
                  ...value,
                  music: {
                    ...value.music!,
                    volume: Number(e.target.value) / 100,
                  },
                })
              }
            />
          </Field>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={value.music.ducking}
              onChange={(e) =>
                onChange({
                  ...value,
                  music: { ...value.music!, ducking: e.target.checked },
                })
              }
            />
            Lower music automatically while narration plays
          </label>
          <p className="text-xs text-zinc-500">
            Music is added to the final video. The voice preview stays
            narration-only.
          </p>
        </>
      )}
    </section>
  );
}
