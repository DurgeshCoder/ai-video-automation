import { createHash } from "node:crypto";
import { stableJson, type JobRequest } from "./contracts";
// A new presentation default must not invalidate pre-upgrade retry keys.
export function matchesJobRequestHash(
  savedHash: string,
  request: JobRequest,
  allowLegacyMotionDefault: boolean,
) {
  const hash = (value: unknown) =>
    createHash("sha256").update(stableJson(value)).digest("hex");
  if (savedHash === hash(request)) return true;
  if (!allowLegacyMotionDefault || !request.config) return false;
  const { diagramStyle: _, ...motion } = request.config.motion;
  return (
    savedHash === hash({ ...request, config: { ...request.config, motion } })
  );
}
