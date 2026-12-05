import {
  SpeechOptionsSchema,
  type SpeechOptions,
} from "../domain/provider-settings";
import { z } from "zod";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { TrackSchema } from "../domain/storyboard";
import type { SpeechProvider, SpeechContext } from "./local-speech";
const Alignment = z.object({
  characters: z.array(z.string().min(1)).min(1),
  character_start_times_seconds: z.array(z.number().nonnegative()),
  character_end_times_seconds: z.array(z.number().nonnegative()),
});
export function alignedWords(raw: unknown) {
  const a = Alignment.parse(raw);
  if (
    a.characters.length !== a.character_start_times_seconds.length ||
    a.characters.length !== a.character_end_times_seconds.length
  )
    throw new Error("Alignment length mismatch");
  const words: { text: string; start: number; end: number }[] = [];
  let word: (typeof words)[number] | undefined;
  a.characters.forEach((char, i) => {
    const start = a.character_start_times_seconds[i],
      end = a.character_end_times_seconds[i];
    if (end < start || (i && start < a.character_end_times_seconds[i - 1]))
      throw new Error("Non-monotonic alignment");
    if (/^\s+$/.test(char)) {
      if (word) words.push(word);
      word = undefined;
    } else {
      if (!word) word = { text: char, start, end };
      else {
        word.text += char;
        word.end = end;
      }
    }
  });
  if (word) words.push(word);
  if (!words.length) throw new Error("Empty alignment");
  return words;
}
// A final provider timestamp can slightly exceed decoded audio. Never stretch the
// whole timeline or accept a word starting outside the file.
export function boundAudioTail(
  words: ReturnType<typeof alignedWords>,
  duration: number,
) {
  if (!Number.isFinite(duration) || duration <= 0)
    throw new Error("Invalid audio duration");
  return words.map((word, index) => {
    if (word.end <= duration) return word;
    if (
      index !== words.length - 1 ||
      word.start >= duration ||
      word.end - duration > 0.100001
    )
      throw new Error(
        "Speech alignment exceeds audio; review provider response",
      );
    return { ...word, end: duration };
  });
}
export class ElevenLabsProvider implements SpeechProvider {
  readonly identity: string;
  private key: string;
  private voice: string;
  private model: string;
  private settings = {
    stability: 0.45,
    similarity_boost: 0.75,
    style: 0.2,
    use_speaker_boost: true,
  };
  constructor(
    private transport: typeof fetch = fetch,
    rawOptions: SpeechOptions = {},
    apiKey?: string,
  ) {
    const options = SpeechOptionsSchema.parse(rawOptions);
    const numberSetting = (name: string, fallback: number) =>
      z.coerce
        .number()
        .min(0)
        .max(1)
        .parse(process.env[name] ?? fallback);
    this.settings = {
      stability:
        options.stability ?? numberSetting("ELEVENLABS_STABILITY", 0.45),
      similarity_boost:
        options.similarity ?? numberSetting("ELEVENLABS_SIMILARITY", 0.75),
      style: options.style ?? numberSetting("ELEVENLABS_STYLE", 0.2),
      use_speaker_boost: true,
    };
    this.key = apiKey ?? process.env.ELEVENLABS_API_KEY?.trim() ?? "";
    this.voice =
      options.voiceId ?? process.env.ELEVENLABS_VOICE_ID?.trim() ?? "";
    this.model =
      options.modelId ||
      process.env.ELEVENLABS_MODEL_ID?.trim() ||
      "eleven_multilingual_v2";
    if (!this.key || !/^[a-zA-Z0-9_-]+$/.test(this.voice))
      throw new Error("ElevenLabs key and valid voice ID required");
    this.identity = JSON.stringify({
      provider: "elevenlabs",
      voice: this.voice,
      model: this.model,
      settings: this.settings,
      format: "mp3_44100_128",
      version: 1,
    });
  }
  async generate(id: string, text: string, context: SpeechContext = {}) {
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error("Unsafe scene id");
    const dir = path.resolve("public/audio");
    await mkdir(dir, { recursive: true });
    const previousText = context.previousText?.trim().slice(-300) || undefined;
    const nextText = context.nextText?.trim().slice(0, 300) || undefined;
    const digest = createHash("sha256")
      .update(
        this.identity +
          JSON.stringify({ text, previousText: previousText ?? "", nextText: nextText ?? "" }),
      )
      .digest("hex");
    const cacheDir = path.resolve("output/speech-cache");
    await mkdir(cacheDir, { recursive: true });
    const responseFile = path.join(
      cacheDir,
      `${id}-${digest.slice(0, 12)}.response.json`,
    );
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(responseFile, "utf8"));
    } catch {
      /* Fresh request; completed responses are resumable. */
    }
    if (!raw) {
      for (let attempt = 0; attempt < 3; attempt++) {
        let response: Response;
        try {
          response = await this.transport(
            `https://api.elevenlabs.io/v1/text-to-speech/${this.voice}/with-timestamps?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: {
                "xi-api-key": this.key,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                text,
                model_id: this.model,
                voice_settings: this.settings,
                ...(previousText ? { previous_text: previousText } : {}),
                ...(nextText ? { next_text: nextText } : {}),
              }),
              signal: AbortSignal.timeout(90000),
            },
          );
        } catch {
          throw new Error(
            "ElevenLabs connection failed; request may have been billed. Retry explicitly.",
          );
        }
        if (!response.ok) {
          if (
            (response.status === 429 || response.status >= 500) &&
            attempt < 2
          ) {
            await new Promise((r) =>
              setTimeout(
                r,
                Math.min(
                  30000,
                  Math.max(
                    1000 * 2 ** attempt,
                    Number(response.headers.get("retry-after")) * 1000 || 0,
                  ),
                ),
              ),
            );
            continue;
          }
          throw new Error(
            `ElevenLabs HTTP ${response.status}; check account, voice access and quota`,
          );
        }
        try {
          raw = await response.json();
        } catch {
          throw new Error("Invalid ElevenLabs response JSON");
        }
        await writeFile(responseFile, JSON.stringify(raw), { mode: 0o600 });
        break;
      }
    }
    const result = z
      .object({
        audio_base64: z
          .string()
          .min(1)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
        alignment: Alignment.nullish(),
        normalized_alignment: Alignment.nullish(),
      })
      .parse(raw);
    const words = alignedWords(result.normalized_alignment ?? result.alignment);
    const mp3 = path.join(dir, `${id}.mp3`),
      wav = path.join(dir, `${id}.wav`);
    await writeFile(mp3, Buffer.from(result.audio_base64, "base64"));
    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-v",
        "error",
        "-i",
        mp3,
        "-af",
        "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar",
        "48000",
        "-ac",
        "1",
        wav,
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
          wav,
        ],
        { encoding: "utf8" },
      ).trim(),
    );
    const { sceneId: _, ...track } = TrackSchema.parse({
      sceneId: id,
      audio: `audio/${id}.wav`,
      durationSeconds,
      provider: "elevenlabs",
      timing: "aligned",
      words: boundAudioTail(words, durationSeconds),
    });
    return track;
  }
}
