import { accountKey } from "./integrations/accounts";
import { archiveJob, storage, bucket } from "./integrations/storage";
import { mixMusic } from "./integrations/music";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { db } from "./runtime";
import { JobRequestSchema } from "./contracts";
import { runGeneration } from "../generation/service";
import { MockStoryboardProvider } from "../generation/mock-provider";
import { OpenAIStoryboardProvider } from "../generation/openai-provider";
import { ElevenLabsProvider } from "../providers/elevenlabs";
import { RenderDataSchema, StoryboardSchema } from "../domain/storyboard";
export function command(
  script: string,
  args: string[],
  timeout = 1800000,
  overrides: NodeJS.ProcessEnv = {},
) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", `scripts/${script}.ts`, ...args],
      {
        stdio: ["ignore", "ignore", "pipe"],
        env: { ...process.env, ...overrides },
      },
    );
    let stderrTail = "";
    child.stderr?.on("data", (chunk: Buffer | string) => {
      stderrTail = (stderrTail + String(chunk)).slice(-2048);
    });
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, timeout);
    child.on("error", () => {
      clearTimeout(timer);
      reject(new Error(`${script}_failed`));
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else {
        console.error(
          JSON.stringify({
            component: "pipeline",
            script,
            exitCode: code,
            stderrTail: stderrTail.trim().slice(-500),
          }),
        );
        reject(new Error(`${script}_failed`));
      }
    });
  });
}
async function sha(file: string) {
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
}
export async function execute(id: string, revision: number) {
  let row = await db.videoJob.findUniqueOrThrow({ where: { id } });
  if (
    row.revision !== revision ||
    [
      "completed",
      "awaiting_script_approval",
      "awaiting_audio_approval",
      "failed",
    ].includes(row.status)
  )
    return;
  // A stalled redelivery could repeat a billable request. Require explicit retry.
  if (row.status === "running") {
    await db.videoJob.update({
      where: { id, revision, status: "running" },
      data: { status: "failed", errorCode: "interrupted_requires_retry" },
    });
    return;
  }
  const claimed = await db.videoJob.updateMany({
    where: { id, revision, status: "queued" },
    data: { status: "running", dispatchPending: false },
  });
  if (!claimed.count) return;
  const request = JobRequestSchema.parse(row.request);
  const directory = path.resolve("output/jobs", id);
  async function stage(name: string) {
    await db.videoJob.update({
      where: { id, revision, status: "running" },
      data: { stage: name },
    });
    console.log(JSON.stringify({ jobId: id, stage: name }));
  }
  try {
    await mkdir(directory, { recursive: true });
    if (
      process.env.ALLOW_LIVE_PROVIDERS !== "true" &&
      (request.storyboardProvider === "openai" ||
        request.speechProvider === "elevenlabs")
    )
      throw new Error("live_providers_disabled");
    if (!row.generationDir) {
      await stage("generating");
      const provider =
        request.storyboardProvider === "mock"
          ? new MockStoryboardProvider()
          : new OpenAIStoryboardProvider({
              apiKey: await accountKey("openai", request.openaiAccountId),
              model: request.openaiModel ?? process.env.OPENAI_MODEL ?? "",
            });
      const generated = await runGeneration(request.generation, provider, {
        rootDir: path.join(directory, "generation"),
      });
      row = await db.videoJob.update({
        where: { id, revision, status: "running" },
        data: { generationDir: generated.directory },
      });
    }
    const storyboard = path.join(row.generationDir!, "storyboard.json");
    if (row.phase === "script") {
      await archiveJob(id, directory);
      await db.videoJob.update({
        where: { id, revision, status: "running" },
        data: {
          status: "awaiting_script_approval",
          stage: "script_review",
        },
      });
      return;
    }
    const config = path.join(directory, "video-config.json");
    if (request.config) await writeFile(config, JSON.stringify(request.config));
    else
      await copyFile(
        path.join(row.generationDir!, "video-config.json"),
        config,
      );
    const identity =
      request.speechProvider === "elevenlabs"
        ? new ElevenLabsProvider(
            fetch,
            request.speechOptions,
            await accountKey("elevenlabs", request.elevenlabsAccountId),
          ).identity
        : `mock:${process.platform}:v1`;
    const speechEnv: NodeJS.ProcessEnv = {
      ELEVENLABS_API_KEY:
        request.speechProvider === "elevenlabs"
          ? await accountKey("elevenlabs", request.elevenlabsAccountId)
          : "",
    };
    for (const [key, env] of Object.entries({
      modelId: "ELEVENLABS_MODEL_ID",
      voiceId: "ELEVENLABS_VOICE_ID",
      stability: "ELEVENLABS_STABILITY",
      similarity: "ELEVENLABS_SIMILARITY",
      style: "ELEVENLABS_STYLE",
    })) {
      const value =
        request.speechOptions?.[
          key as keyof NonNullable<typeof request.speechOptions>
        ];
      if (value !== undefined) speechEnv[env] = String(value);
    }
    const fingerprint = createHash("sha256")
      .update(identity + (await readFile(storyboard, "utf8")))
      .digest("hex");
    const snapshot = path.join(directory, "speech-fingerprint.txt");
    if (row.phase === "preview") {
      await stage("previewing");
      StoryboardSchema.parse(JSON.parse(await readFile(storyboard, "utf8")));
      const prepared = path.join(directory, "preview.prepared.json");
      await command(
        "prepare-sample",
        [
          "--preview",
          "--provider",
          request.speechProvider,
          "--input",
          storyboard,
          "--config",
          config,
          "--output",
          prepared,
        ],
        1800000,
        speechEnv,
      );
      const result = RenderDataSchema.parse(
        JSON.parse(await readFile(prepared, "utf8")),
      );
      const preview = path.join(directory, "preview.wav");
      await copyFile(path.resolve("public", result.tracks[0].audio), preview);
      await writeFile(snapshot, fingerprint);
      await archiveJob(id, directory);
      await db.videoJob.update({
        where: { id, revision, status: "running" },
        data: {
          status: "awaiting_audio_approval",
          previewPath: preview,
          previewSha256: await sha(preview),
        },
      });
    } else {
      if (
        !row.previewPath ||
        !row.approvedPreviewSha256 ||
        row.approvedPreviewSha256 !== (await sha(row.previewPath)) ||
        (await readFile(snapshot, "utf8")) !== fingerprint
      )
        throw new Error("approved_audio_changed");
      await stage("speech");
      const prepared = path.join(directory, "video.prepared.json");
      await command(
        "prepare-sample",
        [
          "--provider",
          request.speechProvider,
          "--input",
          storyboard,
          "--config",
          config,
          "--output",
          prepared,
          ...(existsSync(prepared) ? ["--reuse-audio"] : []),
        ],
        1800000,
        speechEnv,
      );
      const data = RenderDataSchema.parse(
        JSON.parse(await readFile(prepared, "utf8")),
      );
      if (
        (await sha(path.resolve("public", data.tracks[0].audio))) !==
        row.approvedPreviewSha256
      )
        throw new Error("approved_audio_changed");
      const video = path.join(directory, "video.mp4");
      await stage("rendering");
      await command("render", [
        request.generation.format,
        "--input",
        prepared,
        "--config",
        config,
        "--output",
        video,
      ]);
      if (request.music) {
        const asset = await db.mediaAsset.findUniqueOrThrow({
          where: { id: request.music.assetId },
        });
        const musicFile = path.join(directory, "music.m4a");
        await storage().fGetObject(bucket(), asset.objectKey, musicFile);
        await mixMusic(
          video,
          musicFile,
          request.music.volume,
          request.music.ducking,
        );
      }
      await stage("verifying");
      await command("verify", [request.generation.format, "--output", video]);
      await archiveJob(id, directory);
      await db.videoJob.update({
        where: { id, revision, status: "running" },
        data: {
          status: "completed",
          videoPath: video,
          videoSha256: await sha(video),
          errorCode: null,
        },
      });
    }
  } catch (error) {
    const allowed = [
      "live_providers_disabled",
      "approved_audio_changed",
      "prepare-sample_failed",
      "render_failed",
      "verify_failed",
    ];
    const code =
      error instanceof Error && allowed.includes(error.message)
        ? error.message
        : "pipeline_failed";
    await db.videoJob.updateMany({
      where: { id, revision, status: "running" },
      data: { status: "failed", errorCode: code },
    });
    console.error(JSON.stringify({ jobId: id, error: code }));
    throw new Error(code);
  }
}
