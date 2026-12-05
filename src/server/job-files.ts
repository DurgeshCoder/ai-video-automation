import { lstat, rm } from "node:fs/promises";
import path from "node:path";
import { JobId } from "./contracts";

// Never accept artifact paths from database records as deletion targets.
export async function removeJobFiles(id: string, output = "output") {
  JobId.parse(id);
  const root = path.resolve(output);
  for (const parent of [root, path.join(root, "jobs")]) {
    try {
      const stat = await lstat(parent);
      if (!stat.isDirectory() || stat.isSymbolicLink())
        throw new Error("unsafe_directory");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
      throw e;
    }
  }
  await rm(path.join(root, "jobs", id), { recursive: true, force: true });
}
