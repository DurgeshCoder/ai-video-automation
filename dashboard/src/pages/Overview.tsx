import {
  ArrowUpRight,
  ArrowRight,
  Film,
  Headphones,
  Layers3,
  Plus,
  Sparkles,
  Zap,
  CheckCircle2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useStudio } from "../store/studio";
import { Card, CardContent } from "../components/ui/card";
import { Button, Badge, Empty, date } from "../ui";
export default function Overview() {
  const s = useStudio(),
    navigate = useNavigate();
  const waiting = s.counts.awaiting_audio_approval ?? 0;
  const go = (filter = "") => {
    s.patch({ filter, offset: 0, search: "" });
    navigate("/videos");
  };
  return (
    <div className="space-y-7">
      <div className="studio-heading">
        <div>
          <p className="eyebrow">YOUR CREATIVE WORKSPACE</p>
          <h1>Let’s make something worth watching.</h1>
          <p>From your next idea to the final frame. All in one studio.</p>
        </div>
      </div>
      <section className="studio-launch">
        <div>
          <span className="launch-label">
            <Sparkles size={14} /> CREATE WITH AI
          </span>
          <h2>One idea. A whole new video.</h2>
          <p>
            Bring the topic. Shape the story, choose your brand, and make it
            yours.
          </p>
          <Button onClick={() => s.patch({ creating: true })}>
            <Plus size={16} /> Start creating <ArrowRight size={15} />
          </Button>
        </div>
        <div className="launch-stack" aria-hidden="true">
          <div className="launch-frame rear" />
          <div className="launch-frame">
            <span>YOUR NEXT STORY</span>
            <Layers3 size={52} strokeWidth={1} />
            <strong>
              Ideas into
              <br />
              motion.
            </strong>
            <div className="frame-timeline">
              <i />
              <i />
              <i />
              <i />
            </div>
            <small>9:16 · SHORT FORM</small>
          </div>
        </div>
      </section>
      <div className="studio-metrics">
        {[
          {
            label: "Videos created",
            value: Object.values(s.counts).reduce((a, b) => a + b, 0),
            icon: Film,
            hint: "Across your workspace",
            action: () => go(),
          },
          {
            label: "Ready to review",
            value: s.counts.completed ?? 0,
            icon: CheckCircle2,
            hint: "Rendered and verified",
            action: () => go("completed"),
          },
          {
            label: "Needs your approval",
            value: waiting,
            icon: Headphones,
            hint: "Listen before rendering",
            action: () => go("awaiting_audio_approval"),
          },
          {
            label: "Active automations",
            value: s.activeAutomations,
            icon: Zap,
            hint: "Scheduled topic queues",
            action: () => navigate("/automations"),
          },
        ].map((x) => (
          <Card key={x.label} className="metric-card">
            <button onClick={x.action}>
              <div>
                <span>{x.label}</span>
                <x.icon size={17} />
              </div>
              <strong>{x.value}</strong>
              <small>
                {x.hint}
                <ArrowUpRight size={14} />
              </small>
            </button>
          </Card>
        ))}
      </div>
      <div className="studio-overview-grid">
        <Card className="gap-0 overflow-hidden">
          <div className="section-title">
            <div>
              <h2>Recent projects</h2>
              <p>Pick up where you left off.</p>
            </div>
            <Button secondary size="sm" onClick={() => go()}>
              View all <ArrowUpRight size={14} />
            </Button>
          </div>
          {s.jobs.length ? (
            s.jobs.slice(0, 5).map((j) => (
              <button
                className="project-row"
                key={j.id}
                onClick={() => s.patch({ selected: j.id })}
              >
                <span className="project-icon">
                  <Film size={20} />
                </span>
                <span className="project-info">
                  <strong>{j.topic}</strong>
                  <small>
                    {j.request.selection?.brand?.name ?? "Workspace"} ·{" "}
                    {date(j.createdAt)}
                  </small>
                </span>
                <Badge status={j.status} />
                <ArrowUpRight size={16} />
              </button>
            ))
          ) : (
            <Empty
              title="Your first story starts here"
              description="Create a video to see your projects in this space."
            />
          )}
        </Card>
        <div className="space-y-5">
          <Card className="review-card">
            <CardContent>
              <span className="review-icon">
                <Headphones size={20} />
              </span>
              <h2>Your review matters.</h2>
              <p>
                {waiting
                  ? `${waiting} audio preview${waiting === 1 ? "" : "s"} waiting for your ears. Listen, approve, then let the studio render.`
                  : "Every video pauses for your audio approval. You stay in control of the final result."}
              </p>
              <Button
                secondary
                className="w-full"
                onClick={() => go("awaiting_audio_approval")}
              >
                Open approval queue <ArrowRight size={15} />
              </Button>
            </CardContent>
          </Card>
          <Card className="gap-3">
            <CardContent>
              <h2 className="text-sm font-semibold mb-4">
                Connected to your workflow
              </h2>
              {[
                ["OpenAI", s.integrations?.openai.configured],
                ["ElevenLabs", s.integrations?.elevenlabs.configured],
              ].map(([name, ready]) => (
                <div className="provider-line" key={String(name)}>
                  <span>{name}</span>
                  <span className={ready ? "provider-ready" : ""}>
                    {ready ? "Configured" : "Needs setup"}
                  </span>
                </div>
              ))}
              <button
                className="text-link mt-4 text-xs"
                onClick={() => navigate("/integrations")}
              >
                Manage integrations <ArrowUpRight size={13} />
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
