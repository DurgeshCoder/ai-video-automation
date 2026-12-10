import { mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import {
  GenerationRequestSchema,
  GenerationError,
  validateDraft,
  estimateSeconds,
  type StoryboardProvider,
} from "./contracts";
import { VideoConfigSchema } from "../domain/config";
import { validatePresentation } from "./presentation";
import { PROMPT_VERSION } from "./prompt";
export async function runGeneration(
  raw: unknown,
  provider: StoryboardProvider,
  options: {
    rootDir?: string;
    maxAttempts?: number;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
  } = {},
) {
  const parsed = GenerationRequestSchema.safeParse(raw);
  if (!parsed.success)
    throw new GenerationError(
      "invalid_request",
      "Invalid topic, format, duration, channel, notes or scene limit.",
    );
  const request = parsed.data;
  const maxAttempts = options.maxAttempts ?? 3;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 5)
    throw new GenerationError(
      "configuration",
      "Retry attempts must be between 1 and 5.",
    );
  const jobId = randomUUID();
  const directory = path.join(options.rootDir ?? "output/generations", jobId);
  await mkdir(directory, { recursive: true });
  const attempts: Array<{
    attempt: number;
    state: string;
    code?: string;
    delayMs?: number;
  }> = [];
  const job = {
    jobId,
    provider: provider.name,
    promptVersion: PROMPT_VERSION,
    request,
    createdAt: new Date().toISOString(),
    attempts,
  };
  async function save(state: string, extra: Record<string, unknown> = {}) {
    await writeFile(
      path.join(directory, "job.json.tmp"),
      JSON.stringify(
        { ...job, state, updatedAt: new Date().toISOString(), ...extra },
        null,
        2,
      ),
    );
    await rename(
      path.join(directory, "job.json.tmp"),
      path.join(directory, "job.json"),
    );
  }
  await save("queued");
  try {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      attempts.push({ attempt, state: "running" });
      await save("generating");
      try {
        let result = await provider.generate(request);
        await save("validating");
        let draft;
        try {
          draft = validateDraft(result.draft, request);
          if (provider.name === "openai") validatePresentation(draft);
        } catch (validationError) {
          if (
            provider.repair &&
            validationError instanceof GenerationError &&
            ["invalid_content", "request_mismatch"].includes(
              validationError.code,
            ) &&
            validationError.details
          ) {
            await save("repairing");
            result = await provider.repair(
              request,
              result.draft,
              validationError.details,
            );
            await save("validating");
            draft = validateDraft(result.draft, request);
            if (provider.name === "openai") validatePresentation(draft);
            (attempts.at(-1) as { repaired?: boolean }).repaired = true;
          } else {
            throw validationError;
          }
        }
        const estimatedSeconds = estimateSeconds(draft.storyboard);
        const review = {
          status: "required",
          publishApproved: false,
          provider: provider.name,
          estimatedSeconds,
          targetSeconds: request.targetSeconds,
          timing:
            "word-count estimate; measure generated speech before scheduling",
          notes: [
            ...draft.reviewNotes,
            ...(Math.abs(estimatedSeconds - request.targetSeconds) >
            request.targetSeconds * 0.25
              ? [
                  "Estimated length differs by more than 25% from the target; revise the storyboard.",
                ]
              : []),
          ],
        };
        const files = {
          "storyboard.json": draft.storyboard,
          "seo.json": draft.seo,
          "review.json": review,
          "video-config.json": VideoConfigSchema.parse({
            brand: { channelName: request.channel },
          }),
        };
        const hashes: Record<string, string> = {};
        for (const [name, value] of Object.entries(files)) {
          const content = JSON.stringify(value, null, 2) + "\n";
          await writeFile(path.join(directory, name + ".tmp"), content);
          await rename(
            path.join(directory, name + ".tmp"),
            path.join(directory, name),
          );
          hashes[name] = createHash("sha256").update(content).digest("hex");
        }
        attempts.at(-1)!.state = "completed";
        await save("completed", {
          model: result.model,
          responseId: result.responseId,
          usage: result.usage,
          hashes,
          reviewStatus: "required",
        });
        return {
          jobId,
          directory,
          provider: provider.name,
          estimatedSeconds,
          reviewRequired: true,
        };
      } catch (error) {
        const safe =
          error instanceof GenerationError
            ? error
            : new GenerationError(
                "generation_failed",
                "Generation failed without a usable validated result.",
              );
        const entry = attempts.at(-1)!;
        entry.state = "failed";
        entry.code = safe.code;
        if (!safe.retryable || attempt === maxAttempts) throw safe;
        const delayMs = Math.min(
          30000,
          Math.max(
            safe.retryAfterMs,
            500 * 2 ** (attempt - 1) +
              Math.floor((options.random ?? Math.random)() * 250),
          ),
        );
        entry.delayMs = delayMs;
        await save("retrying", { nextAttempt: attempt + 1 });
        await (
          options.sleep ??
          ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
        )(delayMs);
      }
    }
    throw new GenerationError(
      "generation_failed",
      "No generation attempt completed.",
    );
  } catch (error) {
    const safe =
      error instanceof GenerationError
        ? error
        : new GenerationError("generation_failed", "Generation failed.");
    await save("failed", { error: { code: safe.code, message: safe.message } });
    throw safe;
  }
}
