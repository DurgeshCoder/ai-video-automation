import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { bundle } from "@remotion/bundler";

const BUNDLE_DIR = path.resolve("dist/video-bundle");
const HASH_FILE = path.join(BUNDLE_DIR, ".source-hash");

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walkFiles(full)));
    else files.push(full);
  }
  return files;
}

export async function videoSourceHash() {
  const hash = createHash("sha256");
  for (const dir of ["src/video", "src/domain"]) {
    for (const file of await walkFiles(path.resolve(dir))) {
      hash.update(path.relative(process.cwd(), file));
      hash.update(await readFile(file));
    }
  }
  return hash.digest("hex");
}

export async function buildVideoBundle() {
  const serveUrl = await bundle({
    entryPoint: path.resolve("src/video/index.ts"),
    publicDir: path.resolve("public"),
    outDir: BUNDLE_DIR,
  });
  await writeFile(HASH_FILE, await videoSourceHash());
  return serveUrl;
}

// Webpack's bundle copies public/ once. Docker's prebuilt copy cannot contain
// later uploads or speech tracks from mounted volumes. Refresh those assets
// before returning a cached serve URL (no rebuild or provider call required).
export async function refreshBundleAssets(
  bundleDir: string,
  publicDir: string,
) {
  const destination = path.join(bundleDir, "public");
  await mkdir(destination, { recursive: true });
  await cp(publicDir, destination, { recursive: true, force: true });
}

export async function resolveVideoBundle(forceRebundle = false) {
  if (
    !forceRebundle &&
    existsSync(path.join(BUNDLE_DIR, "index.html")) &&
    existsSync(HASH_FILE)
  ) {
    const cached = (await readFile(HASH_FILE, "utf8")).trim();
    if (cached === (await videoSourceHash())) {
      await refreshBundleAssets(BUNDLE_DIR, path.resolve("public"));
      return BUNDLE_DIR;
    }
  }
  return bundle({
    entryPoint: path.resolve("src/video/index.ts"),
    publicDir: path.resolve("public"),
  });
}
