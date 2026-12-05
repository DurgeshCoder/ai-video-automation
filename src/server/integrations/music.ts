import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { rename, stat } from "node:fs/promises";
const exec = promisify(execFile);
export async function normalizeMusic(input: string, output: string) {
  const { stdout } = await exec(
    "ffprobe",
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", input],
    { timeout: 15000, maxBuffer: 1024 * 1024 },
  );
  const probe = JSON.parse(stdout),
    duration = Number(probe.format?.duration);
  if (
    !Number.isFinite(duration) ||
    duration < 1 ||
    duration > 1800 ||
    !probe.streams.some((s: any) => s.codec_type === "audio") ||
    probe.streams.some(
      (s: any) => s.codec_type === "video" && !s.disposition?.attached_pic,
    )
  )
    throw new Error("invalid_music");
  await exec(
    "ffmpeg",
    [
      "-nostdin",
      "-y",
      "-v",
      "error",
      "-i",
      input,
      "-vn",
      "-map_metadata",
      "-1",
      "-ac",
      "2",
      "-ar",
      "48000",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      output,
    ],
    { timeout: 120000 },
  );
  return { duration, bytes: (await stat(output)).size };
}
export function musicFilter(volume: number, ducking: boolean) {
  if (!Number.isFinite(volume) || volume < 0.01 || volume > 0.5)
    throw new Error("invalid_volume");
  return ducking
    ? `[0:a]asplit=2[voice][side];[1:a]volume=${volume}[bg];[bg][side]sidechaincompress=threshold=0.025:ratio=8:attack=15:release=350[ducked];[voice][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:latency=1[out]`
    : `[1:a]volume=${volume}[bg];[0:a][bg]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:latency=1[out]`;
}
export async function mixMusic(
  video: string,
  music: string,
  volume: number,
  ducking: boolean,
) {
  const output = video.replace(/\.mp4$/, ".mixed.mp4");
  await exec(
    "ffmpeg",
    [
      "-nostdin",
      "-y",
      "-v",
      "error",
      "-i",
      video,
      "-stream_loop",
      "-1",
      "-i",
      music,
      "-filter_complex",
      musicFilter(volume, ducking),
      "-map",
      "0:v:0",
      "-map",
      "[out]",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      output,
    ],
    { timeout: 300000 },
  );
  await rename(output, video);
}
