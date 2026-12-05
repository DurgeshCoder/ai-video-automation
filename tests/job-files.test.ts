import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
  access,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { removeJobFiles } from "../src/server/job-files";
test("job cleanup removes only its own directory and does not follow child symlinks", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "job-cleanup-"));
  const id = randomUUID();
  try {
    await mkdir(path.join(root, "jobs", id), { recursive: true });
    await writeFile(path.join(root, "keep"), "shared");
    await symlink(path.join(root, "keep"), path.join(root, "jobs", id, "link"));
    await removeJobFiles(id, root);
    await assert.rejects(access(path.join(root, "jobs", id)));
    assert.equal(await readFile(path.join(root, "keep"), "utf8"), "shared");
    await removeJobFiles(id, root);
    await assert.rejects(removeJobFiles("../keep", root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("job cleanup refuses a symlinked jobs parent and permits missing output", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "job-cleanup-"));
  try {
    await mkdir(path.join(root, "elsewhere"));
    await symlink(path.join(root, "elsewhere"), path.join(root, "jobs"));
    await assert.rejects(
      removeJobFiles(randomUUID(), root),
      /unsafe_directory/,
    );
    await removeJobFiles(randomUUID(), path.join(root, "missing"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
