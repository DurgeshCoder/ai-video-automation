import type { JobRequest } from "../../src/server/contracts";
export type Settings = JobRequest;
export interface Job {
  id: string;
  topic: string;
  format: string;
  status: string;
  stage: string;
  attempt: number;
  createdAt: string;
  updatedAt: string;
  error: string | null;
  previewSha256: string | null;
  videoSha256: string | null;
  request: Settings;
  publication?: {
    status: string;
    youtubeId: string | null;
    actualPrivacy: string | null;
  } | null;
  artifacts: { preview: string | null; video: string | null };
}
export interface Automation {
  id: string;
  name: string;
  topics: string[];
  intervalMinutes: number;
  enabled: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastJobId: string | null;
  lastError: string | null;
  runCount: number;
  request: Settings;
}
export interface Integrations {
  liveEnabled: boolean;
  openai: { configured: boolean; model: string };
  elevenlabs: { configured: boolean; model: string; voiceId: string };
  publishing: boolean;
  music: boolean;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
let token = "";
export const setToken = (value: string) => {
  token = value;
};
export async function api<T>(
  url: string,
  method = "GET",
  body?: unknown,
  key?: string,
): Promise<T> {
  const r = await fetch(`/v1${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    const data = await r.json().catch(() => ({ error: "request_failed" }));
    throw new ApiError(
      r.status,
      r.status === 401
        ? "Session expired. Please sign in again."
        : data.error.replaceAll("_", " "),
    );
  }
  return r.status === 204 ? (undefined as T) : await r.json();
}
export async function media(url: string) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("Unable to load this preview");
  return URL.createObjectURL(await r.blob());
}

export interface BrandProfile {
  id: string;
  name: string;
  config: NonNullable<Settings["config"]>;
  archived: boolean;
}
export interface YoutubeChannel {
  id: string;
  name: string;
  identifier: string;
  archived: boolean;
}

export async function uploadLogo(
  file: File,
): Promise<{ path: string; previewUrl: string }> {
  const r = await fetch("/v1/assets/logo", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": file.type },
    body: file,
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(data.error?.replaceAll("_", " ") ?? "Logo upload failed");
  return data;
}

export interface ProviderAccount {
  id: string;
  name: string;
  provider: "openai" | "elevenlabs";
  archived: boolean;
}
export interface MediaAsset {
  id: string;
  name: string;
  kind: string;
  duration: number | null;
  bytes: number;
  attribution: string;
  archived: boolean;
}
export async function uploadMusic(
  file: File,
  name: string,
  attribution: string,
) {
  const query = new URLSearchParams({ name, attribution, licensed: "true" });
  const response = await fetch("/v1/media/music?" + query, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": file.type || "application/octet-stream",
    },
    body: file,
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error((body.error || "upload_failed").replaceAll("_", " "));
  return body as MediaAsset;
}
