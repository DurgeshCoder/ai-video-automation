import { createHash } from "node:crypto";
import { stableJson, type JobRequest } from "./contracts";

// New presentation/workflow defaults must not invalidate pre-upgrade retry keys.
export function matchesJobRequestHash(
  savedHash: string,
  request: JobRequest,
  allowLegacyMotionDefault: boolean,
) {
  const hash = (value: unknown) =>
    createHash("sha256").update(stableJson(value)).digest("hex");
  if (savedHash === hash(request)) return true;

  const { reviewScript, ...withoutReviewScript } = request;
  if (!reviewScript && savedHash === hash(withoutReviewScript)) return true;

  if (request.config) {
    const { scenePaddingFrames: _, ...motionNoPad } = request.config.motion;
    const candidates: unknown[] = [
      { ...request, config: { ...request.config, motion: motionNoPad } },
      ...(reviewScript
        ? []
        : [
            {
              ...withoutReviewScript,
              config: { ...request.config, motion: motionNoPad },
            },
          ]),
    ];
    if (allowLegacyMotionDefault) {
      const { diagramStyle: __, ...legacyMotion } = motionNoPad;
      candidates.push(
        { ...request, config: { ...request.config, motion: legacyMotion } },
        ...(reviewScript
          ? []
          : [
              {
                ...withoutReviewScript,
                config: { ...request.config, motion: legacyMotion },
              },
            ]),
      );
    }
    if (candidates.some((c) => savedHash === hash(c))) return true;
  }
  return false;
}
