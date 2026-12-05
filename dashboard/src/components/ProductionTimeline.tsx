import {
  Check,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Headphones,
  ShieldCheck,
} from "lucide-react";
import type { Job } from "../api";
import { productionTimeline } from "../lib/production";
export default function ProductionTimeline({ job }: { job: Job }) {
  const steps = productionTimeline(job);
  const current = steps.find((s) =>
    ["active", "waiting", "failed"].includes(s.state),
  );
  return (
    <section
      className="production-progress"
      aria-label="Video production timeline"
    >
      <div className="production-progress-heading">
        <div>
          <p className="eyebrow">FROM TOPIC TO VIDEO</p>
          <h2>
            {job.status === "completed"
              ? "Your video is ready to review"
              : job.status === "failed"
                ? "Production needs attention"
                : job.status === "awaiting_script_approval"
                  ? "Review & edit your script"
                  : job.status === "awaiting_audio_approval"
                    ? "Your voice check is next"
                    : job.status === "queued"
                      ? "Waiting for the production worker"
                      : (current?.title ?? "Preparing your video")}
          </h2>
        </div>
        <span className="production-attempt">Attempt {job.attempt} / 3</span>
      </div>
      <ol className="production-timeline">
        {steps.map((step, i) => (
          <li
            key={step.id}
            className={`production-step is-${step.state}`}
            aria-current={
              ["active", "waiting", "failed"].includes(step.state)
                ? "step"
                : undefined
            }
          >
            <span className="production-step-marker" aria-hidden="true">
              {step.state === "done" ? (
                <Check size={16} />
              ) : step.state === "failed" ? (
                <CircleAlert size={16} />
              ) : step.state === "active" ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : step.state === "waiting" ? (
                step.id === "approval" ? (
                  <Headphones size={16} />
                ) : (
                  <Clock3 size={16} />
                )
              ) : (
                i + 1
              )}
            </span>
            <div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
              <span className="production-step-state">
                {
                  {
                    done: "Complete",
                    active: "In progress",
                    waiting:
                      step.id === "approval" ||
                      job.status === "awaiting_script_approval"
                        ? "Action required"
                        : "Queued",
                    failed: "Stopped at this phase",
                    pending: "Upcoming",
                  }[step.state]
                }
              </span>
            </div>
          </li>
        ))}
      </ol>
      <div className="production-progress-note">
        <ShieldCheck size={14} />
        <span>
          Live server stages · refreshed every 3 seconds · publication requires
          separate approval.
        </span>
      </div>
    </section>
  );
}
