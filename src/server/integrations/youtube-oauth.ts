import { Router } from "express";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { db } from "../runtime";
import { seal, unseal } from "./secrets";
import { googleClient, oauthConfig, youtubeScopes } from "./youtube-client";
import { JobId } from "../contracts";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const youtubeRouter = Router(),
  oauthRouter = Router();
youtubeRouter.get("/youtube/connections", async (_req, res) => {
  let configured = true;
  try {
    oauthConfig();
  } catch {
    configured = false;
  }
  res.json({
    configured,
    publishingEnabled: process.env.ALLOW_YOUTUBE_PUBLISHING === "true",
    items: await db.youtubeConnection.findMany({
      select: {
        id: true,
        channelId: true,
        channelProfileId: true,
        name: true,
        createdAt: true,
      },
    }),
  });
});
youtubeRouter.post("/youtube/connect", async (_req, res) => {
  const cfg = oauthConfig(),
    state = randomBytes(32).toString("base64url"),
    browser = randomBytes(32).toString("base64url"),
    verifier = randomBytes(32).toString("base64url");
  await db.oAuthAttempt.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  await db.oAuthAttempt.create({
    data: {
      stateHash: hash(state),
      browserHash: hash(browser),
      verifier: seal(verifier, "oauth:" + hash(state)),
      expiresAt: new Date(Date.now() + 600000),
    },
  });
  res.cookie("studio_oauth", browser, {
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.redirect.startsWith("https:"),
    path: "/oauth/youtube/callback",
    maxAge: 600000,
  });
  const query = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirect,
    response_type: "code",
    scope: youtubeScopes.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  res.json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + query });
});
oauthRouter.get("/oauth/youtube/callback", async (req, res) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  const parsed = z
    .object({
      state: z.string().min(20).max(100),
      code: z.string().max(4096).optional(),
      error: z.string().optional(),
    })
    .safeParse(req.query);
  if (!parsed.success) {
    res.status(400).send("Invalid OAuth response.");
    return;
  }
  const cookie =
    (req.headers.cookie || "")
      .split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("studio_oauth="))
      ?.slice(13) || "";
  const stateHash = hash(parsed.data.state),
    attempt = await db.oAuthAttempt.findUnique({ where: { stateHash } });
  if (
    !attempt ||
    attempt.browserHash !== hash(cookie) ||
    attempt.expiresAt < new Date()
  ) {
    res
      .status(400)
      .send(
        "OAuth session expired or does not match this browser. Start again from the dashboard.",
      );
    return;
  }
  const claim = await db.oAuthAttempt.deleteMany({
    where: {
      stateHash,
      browserHash: hash(cookie),
      expiresAt: { gt: new Date() },
    },
  });
  res.clearCookie("studio_oauth", { path: "/oauth/youtube/callback" });
  if (!claim.count || parsed.data.error || !parsed.data.code) {
    res
      .status(400)
      .send("YouTube connection cancelled. Return to the dashboard.");
    return;
  }
  try {
    const client = googleClient(),
      tokens = await client.exchange(
        parsed.data.code,
        unseal(attempt.verifier, "oauth:" + stateHash),
      );
    if (!tokens.refresh_token) throw new Error("offline_access_required");
    if (
      tokens.scope &&
      youtubeScopes.some((scope) => !tokens.scope!.split(" ").includes(scope))
    )
      throw new Error("youtube_scope_missing");
    const channels = await client.channels(tokens.access_token);
    // A single OAuth identity must unambiguously identify the upload destination.
    if (channels.length !== 1) throw new Error("select_single_youtube_channel");
    const ch = channels[0];
    await db.$transaction(async (tx) => {
      const profile = await tx.youtubeChannel.upsert({
        where: { identifier: ch.id },
        create: { name: ch.snippet.title, identifier: ch.id },
        update: { name: ch.snippet.title, archived: false },
      });
      await tx.youtubeConnection.upsert({
        where: { channelId: ch.id },
        create: {
          channelId: ch.id,
          channelProfileId: profile.id,
          name: ch.snippet.title,
          refreshToken: seal(tokens.refresh_token!, "youtube:" + ch.id),
        },
        update: {
          name: ch.snippet.title,
          refreshToken: seal(tokens.refresh_token!, "youtube:" + ch.id),
        },
      });
    });
    res.redirect("/resources?youtube=connected");
  } catch {
    res
      .status(400)
      .send(
        "YouTube connection could not be completed. Check OAuth consent, scopes and channel, then reconnect from the dashboard.",
      );
  }
});
youtubeRouter.delete("/youtube/connections/:id", async (req, res) => {
  const id = JobId.parse(req.params.id),
    row = await db.youtubeConnection.findUnique({ where: { id } });
  if (!row) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  if (
    await db.publication.count({
      where: {
        channelId: row.channelId,
        status: { in: ["queued", "uploading", "uncertain"] },
      },
    })
  ) {
    res.status(409).json({ error: "publication_in_progress" });
    return;
  }
  await db.youtubeConnection.delete({ where: { id } });
  res.status(204).end();
});
