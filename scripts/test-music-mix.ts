import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { mixMusic } from "../src/server/integrations/music";
const root = "output/checks/music-mix";
await mkdir(root, { recursive: true });
execFileSync("ffmpeg", [
  "-nostdin",
  "-y",
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "color=c=black:s=1920x1080:r=30:d=4",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=1000:sample_rate=48000:duration=4,volume=enable='gte(t,2)':volume=0",
  "-c:v",
  "libx264",
  "-preset",
  "ultrafast",
  "-pix_fmt",
  "yuv420p",
  "-c:a",
  "aac",
  "-shortest",
  root + "/video.mp4",
]);
execFileSync("ffmpeg", [
  "-nostdin",
  "-y",
  "-v",
  "error",
  "-f",
  "lavfi",
  "-i",
  "sine=frequency=220:sample_rate=48000:duration=4",
  root + "/music.wav",
]);
await mixMusic(root + "/video.mp4", root + "/music.wav", 0.3, true);
function rms(start: number) {
  const pcm = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    root + "/video.mp4",
    "-af",
    "bandpass=f=220:width_type=h:width=20",
    "-ss",
    String(start),
    "-t",
    "0.4",
    "-f",
    "f32le",
    "-ac",
    "1",
    "-ar",
    "48000",
    "pipe:1",
  ]);
  let sum = 0;
  for (let i = 0; i < pcm.length; i += 4) sum += pcm.readFloatLE(i) ** 2;
  return Math.sqrt(sum / (pcm.length / 4));
}
const duringSpeech = rms(1),
  duringSilence = rms(3.4);
assert.ok(
  duringSpeech < duringSilence * 0.8,
  `music did not duck: ${duringSpeech} / ${duringSilence}`,
);
const probe = JSON.parse(
  execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      root + "/video.mp4",
    ],
    { encoding: "utf8" },
  ),
);
assert.equal(
  probe.streams.find((s: any) => s.codec_type === "video").width,
  1920,
);
assert.ok(Math.abs(Number(probe.format.duration) - 4) < 0.15);
execFileSync("ffmpeg", [
  "-v",
  "error",
  "-i",
  root + "/video.mp4",
  "-f",
  "null",
  "-",
]);
const evidence = {
  duringSpeech,
  duringSilence,
  ratio: duringSpeech / duringSilence,
  duration: probe.format.duration,
  decode: "passed",
  format: "1920x1080 30fps",
};
await writeFile(root + "/result.json", JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence));
