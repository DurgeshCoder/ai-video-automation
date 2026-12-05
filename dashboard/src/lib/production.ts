import type { Job, Settings, Integrations } from "../api";
export const productionSteps = [
  {
    id: "generating",
    title: "Script & storyboard",
    description:
      "Hook, teaching scenes, quiz and SEO. Structured content is validated.",
  },
  {
    id: "previewing",
    title: "Voice preview",
    description: "First-scene narration with your configured voice.",
  },
  {
    id: "approval",
    title: "Your audio approval",
    description: "Listen before committing to the complete video.",
  },
  {
    id: "speech",
    title: "Voiceover & captions",
    description:
      "Full narration, word timestamps and audio-driven scene timing.",
  },
  {
    id: "rendering",
    title: "Animate & render",
    description:
      "Brand styling, diagrams, code, transitions and synced captions → MP4.",
  },
  {
    id: "verifying",
    title: "Quality checks",
    description:
      "Resolution, frame rate, duration and full audio/video decoding.",
  },
  {
    id: "ready",
    title: "Video ready",
    description: "Preview and download. Publishing needs separate approval.",
  },
] as const;
export type StepState = "done" | "active" | "waiting" | "failed" | "pending";
export function productionTimeline(job: Pick<Job, "status" | "stage">) {
  let current = productionSteps.findIndex((s) => s.id === job.stage);
  if (job.status === "completed") current = productionSteps.length - 1;
  if (job.status === "awaiting_script_approval" || job.stage === "script_review")
    current = 0;
  if (job.status === "awaiting_audio_approval") current = 2;
  // Unknown stages never imply earlier stages completed.
  if (current < 0) current = 0;
  return productionSteps.map((step, index) => ({
    ...step,
    state: (job.status === "completed" || index < current
      ? "done"
      : index > current
        ? "pending"
        : job.status === "failed"
          ? "failed"
          : job.status === "queued" ||
              job.status === "awaiting_script_approval" ||
              job.status === "awaiting_audio_approval"
            ? "waiting"
            : "active") as StepState,
  }));
}
export function productionBlockers(
  draft: Settings,
  integrations: Integrations,
) {
  const reasons: string[] = [];
  if (
    (draft.storyboardProvider === "openai" ||
      draft.speechProvider === "elevenlabs") &&
    !integrations.liveEnabled
  )
    reasons.push("Live generation is disabled on this server.");
  if (
    draft.storyboardProvider === "openai" &&
    ((!integrations.openai.configured && !draft.openaiAccountId) ||
      !(draft.openaiModel || integrations.openai.model))
  )
    reasons.push("Configure an OpenAI key and model in Integrations.");
  if (
    draft.speechProvider === "elevenlabs" &&
    ((!integrations.elevenlabs.configured && !draft.elevenlabsAccountId) ||
      !(draft.speechOptions?.voiceId || integrations.elevenlabs.voiceId))
  )
    reasons.push("Configure an ElevenLabs key and voice in Integrations.");
  return reasons;
}
export function applyProductionPreset(
  draft: Settings,
  mode: "production" | "mock",
): Settings {
  return {
    ...draft,
    selection: undefined,
    storyboardProvider: mode === "production" ? "openai" : "mock",
    speechProvider: mode === "production" ? "elevenlabs" : "mock",
    generation: {
      ...draft.generation,
      targetSeconds: draft.generation.format === "short" ? 75 : 180,
      maxScenes: 8,
    },
  };
}
