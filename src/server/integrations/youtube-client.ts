import { z } from "zod";
export const youtubeScopes = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
];
export function oauthConfig() {
  const clientId = process.env.YOUTUBE_CLIENT_ID,
    secret = process.env.YOUTUBE_CLIENT_SECRET;
  const redirect =
    process.env.YOUTUBE_REDIRECT_URI ||
    "http://localhost:3000/oauth/youtube/callback";
  const url = new URL(redirect);
  if (
    !clientId ||
    !secret ||
    (url.protocol !== "https:" &&
      url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1")
  )
    throw new Error("youtube_oauth_not_configured");
  return { clientId, secret, redirect };
}
export function validSession(url: string) {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    !["www.googleapis.com", "youtube.googleapis.com"].includes(
      parsed.hostname,
    ) ||
    !parsed.pathname.startsWith("/upload/youtube/")
  )
    throw new Error("invalid_upload_session");
  return url;
}
export function googleClient(transport: typeof fetch = fetch) {
  const request = async (url: string, init: RequestInit = {}) =>
    transport(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(120000),
    });
  async function json(url: string, init: RequestInit) {
    const response = await request(url, init);
    if (!response.ok)
      throw new Error("youtube_request_failed_" + response.status);
    return response.json();
  }
  async function token(body: Record<string, string>) {
    const cfg = oauthConfig();
    const result = await json("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.secret,
        ...body,
      }),
    });
    return z
      .object({
        access_token: z.string().min(1),
        refresh_token: z.string().optional(),
        scope: z.string().optional(),
      })
      .parse(result);
  }
  return {
    exchange: (code: string, verifier: string) =>
      token({
        code,
        code_verifier: verifier,
        redirect_uri: oauthConfig().redirect,
        grant_type: "authorization_code",
      }),
    refresh: (refresh_token: string) =>
      token({ refresh_token, grant_type: "refresh_token" }),
    channels: async (access: string) => {
      const data = await json(
        "https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true",
        { headers: { Authorization: "Bearer " + access } },
      );
      return z
        .object({
          items: z
            .array(
              z.object({
                id: z.string().regex(/^UC[a-zA-Z0-9_-]{22}$/),
                snippet: z.object({ title: z.string() }),
              }),
            )
            .min(1),
        })
        .parse(data).items;
    },
    start: async (access: string, metadata: unknown, size: number) => {
      const response = await request(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false",
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + access,
            "Content-Type": "application/json",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": String(size),
          },
          body: JSON.stringify(metadata),
        },
      );
      if (!response.ok) throw new Error("youtube_upload_start_failed");
      return validSession(response.headers.get("location") || "");
    },
    status: (session: string, access: string, size: number) =>
      request(validSession(session), {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + access,
          "Content-Length": "0",
          "Content-Range": `bytes */${size}`,
        },
      }),
    chunk: (
      session: string,
      access: string,
      body: Buffer,
      start: number,
      total: number,
    ) =>
      request(validSession(session), {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + access,
          "Content-Type": "video/mp4",
          "Content-Length": String(body.length),
          "Content-Range": `bytes ${start}-${start + body.length - 1}/${total}`,
        },
        body: new Uint8Array(body),
      }),
  };
}
export function uploadedOffset(response: Response, total: number) {
  if (response.status !== 308) throw new Error("upload_state_unknown");
  const range = response.headers.get("range");
  if (!range) return 0;
  const match = /^bytes=0-(\d+)$/.exec(range),
    offset = match ? Number(match[1]) + 1 : NaN;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > total)
    throw new Error("invalid_upload_offset");
  return offset;
}
