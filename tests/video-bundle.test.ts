import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { refreshBundleAssets } from "../scripts/video-bundle";

test("cached bundle receives logos and speech created after image build", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "video-bundle-assets-"));
  try {
    const bundle = path.join(root, "bundle"),
      source = path.join(root, "public");
    await mkdir(bundle);
    await mkdir(path.join(source, "branding"), { recursive: true });
    await writeFile(path.join(bundle, "index.html"), "compiled-code");
    await writeFile(path.join(source, "branding", "logo.svg"), "initial-logo");
    await refreshBundleAssets(bundle, source);
    // These directories only exist at runtime, after the cached bundle is built.
    await mkdir(path.join(source, "uploads"));
    await mkdir(path.join(source, "audio"));
    await writeFile(
      path.join(source, "uploads", "new-logo.png"),
      Buffer.from([1, 2, 3]),
    );
    await writeFile(
      path.join(source, "audio", "new-speech.wav"),
      Buffer.from([4, 5, 6]),
    );
    await writeFile(path.join(source, "branding", "logo.svg"), "updated-logo");
    await refreshBundleAssets(bundle, source);
    await refreshBundleAssets(bundle, source);
    for (const file of [
      "uploads/new-logo.png",
      "audio/new-speech.wav",
      "branding/logo.svg",
    ])
      assert.deepEqual(
        await readFile(path.join(bundle, "public", file)),
        await readFile(path.join(source, file)),
      );
    assert.equal(
      await readFile(path.join(bundle, "index.html"), "utf8"),
      "compiled-code",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
