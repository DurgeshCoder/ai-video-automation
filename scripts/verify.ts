import { execFileSync, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import {
  RenderDataSchema,
  totalFrames,
  dimensions,
} from "../src/domain/storyboard";
import { options } from "./options";
const { values, positionals } = options();
const format = positionals[0] ?? "short";
assert(format === "short" || format === "landscape");
const file = values.output ?? `output/redis-${format}.mp4`;
const probe = JSON.parse(
  execFileSync(
    "ffprobe",
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
    { encoding: "utf8" },
  ),
);
const video = probe.streams.find((s: any) => s.codec_type === "video");
const audio = probe.streams.find((s: any) => s.codec_type === "audio");
assert(video);
assert(audio);
assert.equal(video.width, dimensions[format].width);
assert.equal(video.height, dimensions[format].height);
assert.equal(video.r_frame_rate, "30/1");
assert.equal(video.codec_name, "h264");
assert.equal(audio.codec_name, "aac");
const data = RenderDataSchema.parse(
  JSON.parse(await readFile(file.slice(0, -4) + ".props.json", "utf8")),
);
assert(Math.abs(Number(probe.format.duration) - totalFrames(data) / 30) < 0.15);
execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], {
  timeout: 120000,
});
const volumeProbe = spawnSync(
  "ffmpeg",
  ["-v", "info", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"],
  { encoding: "utf8", timeout: 120000 },
);
const volumeLog = volumeProbe.stderr ?? "";
const meanMatch = volumeLog.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
const maxMatch = volumeLog.match(/max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
const meanVolumeDb = meanMatch ? Number(meanMatch[1]) : null;
const maxVolumeDb = maxMatch ? Number(maxMatch[1]) : null;
if (maxVolumeDb !== null) {
  assert(maxVolumeDb > -60, `Audio appears silent (max_volume ${maxVolumeDb} dB)`);
  assert(maxVolumeDb <= 0.5, `Audio clipping detected (max_volume ${maxVolumeDb} dB)`);
}
await writeFile(
  `${file}.verification.json`,
  JSON.stringify(
    { ...probe, audioLevels: { meanVolumeDb, maxVolumeDb } },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    verified: file,
    width: video.width,
    height: video.height,
    fps: video.r_frame_rate,
    duration: probe.format.duration,
    video: video.codec_name,
    audio: audio.codec_name,
    meanVolumeDb,
    maxVolumeDb,
    decode: "passed",
  }),
);
