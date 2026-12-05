import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { TrackSchema } from "../domain/storyboard";
export type SpeechContext = {
  previousText?: string;
  nextText?: string;
};
export interface SpeechProvider {
  generate(
    id: string,
    text: string,
    context?: SpeechContext,
  ): Promise<Omit<z.infer<typeof TrackSchema>, "sceneId">>;
}
// Development adapter only. macOS speech is not production Hinglish TTS.
export class LocalSpeechProvider implements SpeechProvider {
  async generate(id: string, text: string) {
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Unsafe scene id");
    const dir = path.resolve("public/audio");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${id}.txt`), text);
    if (process.platform === "linux") {
      execFileSync(
        "espeak-ng",
        [
          "-v",
          /[\u0900-\u097f]/.test(text) ? "hi" : "en",
          "-s",
          "165",
          "-f",
          path.join(dir, `${id}.txt`),
          "-w",
          path.join(dir, `${id}.aiff`),
        ],
        { timeout: 120000 },
      );
    } else {
      execFileSync(
        "say",
        [
          "-v",
          "Aman",
          "-r",
          "165",
          "-f",
          path.join(dir, `${id}.txt`),
          "-o",
          path.join(dir, `${id}.aiff`),
        ],
        { timeout: 120000 },
      );
    }
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        "-i",
        path.join(dir, `${id}.aiff`),
        "-af",
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar",
        "48000",
        "-ac",
        "1",
        path.join(dir, `${id}.wav`),
      ],
      { timeout: 30000 },
    );
    const durationSeconds = Number(
      execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "default=nw=1:nk=1",
          path.join(dir, `${id}.wav`),
        ],
        { encoding: "utf8" },
      ).trim(),
    );
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0)
      throw new Error(
        `Speech generation produced invalid audio for ${id}; check system voice availability and speech-service permissions.`,
      );
    return {
      audio: `audio/${id}.wav`,
      durationSeconds,
      provider: "local-mock" as const,
      timing: "estimated" as const,
    };
  }
}
