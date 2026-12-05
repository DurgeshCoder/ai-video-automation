import { parseArgs } from "node:util";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { loadEnvFile } from "node:process";
import { OpenAIStoryboardProvider } from "../src/generation/openai-provider";
import { MockStoryboardProvider } from "../src/generation/mock-provider";
import { runGeneration } from "../src/generation/service";
import { GenerationError } from "../src/generation/contracts";
try {
  if (existsSync(".env")) loadEnvFile(".env");
  const { values } = parseArgs({
    options: {
      topic: { type: "string" },
      provider: { type: "string" },
      channel: { type: "string" },
      format: { type: "string" },
      "target-seconds": { type: "string" },
      "max-scenes": { type: "string" },
      "notes-file": { type: "string" },
      output: { type: "string" },
    },
  });
  const mode = values.provider ?? process.env.PROVIDER_MODE ?? "mock";
  if (mode !== "mock" && mode !== "openai")
    throw new GenerationError(
      "configuration",
      "Provider must be mock or openai.",
    );
  function integerEnv(
    name: string,
    fallback: number,
    min: number,
    max: number,
  ) {
    const n = Number(process.env[name] || fallback);
    if (!Number.isInteger(n) || n < min || n > max)
      throw new GenerationError(
        "configuration",
        `${name} is outside its allowed range.`,
      );
    return n;
  }
  const provider =
    mode === "mock"
      ? new MockStoryboardProvider()
      : new OpenAIStoryboardProvider({
          apiKey: process.env.OPENAI_API_KEY ?? "",
          model: process.env.OPENAI_MODEL ?? "",
          timeoutMs: integerEnv("OPENAI_TIMEOUT_MS", 60000, 1000, 120000),
          maxOutputTokens: integerEnv(
            "OPENAI_MAX_OUTPUT_TOKENS",
            7000,
            1000,
            16000,
          ),
        });
  const result = await runGeneration(
    {
      topic: values.topic,
      channel: values.channel,
      format: values.format,
      targetSeconds: values["target-seconds"]
        ? Number(values["target-seconds"])
        : undefined,
      maxScenes: values["max-scenes"]
        ? Number(values["max-scenes"])
        : undefined,
      sourceNotes: values["notes-file"]
        ? await readFile(values["notes-file"], "utf8")
        : undefined,
    },
    provider,
    {
      rootDir: values.output,
      maxAttempts: integerEnv("GENERATION_MAX_ATTEMPTS", 3, 1, 5),
    },
  );
  console.log(JSON.stringify({ state: "completed", ...result }, null, 2));
} catch (error) {
  const safe =
    error instanceof GenerationError
      ? error
      : new GenerationError(
          "command_failed",
          "Generation command failed. Check input files and output permissions.",
        );
  console.error(
    JSON.stringify({ state: "failed", code: safe.code, message: safe.message }),
  );
  process.exitCode = 1;
}
