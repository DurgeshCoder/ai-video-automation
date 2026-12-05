import DeleteVideoButton from "../components/DeleteVideoButton";
import {
  Grid2X2,
  List,
  Plus,
  Search,
  Film,
  ArrowUpRight,
  Play,
} from "lucide-react";
import { useStudio } from "../store/studio";
import { Button, Badge, Empty, date } from "../ui";
import { Input } from "../components/ui/input";
import { Card } from "../components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { JobTable } from "../Jobs";
const filters = [
  ["", "All videos"],
  ["completed", "Ready"],
  ["awaiting_script_approval", "Script review"],
  ["awaiting_audio_approval", "Needs approval"],
  ["running", "In production"],
  ["queued", "Queued"],
  ["failed", "Failed"],
];
export default function Library() {
  const s = useStudio(),
    jobs = s.jobs.filter((j) =>
      j.topic.toLowerCase().includes(s.search.toLowerCase()),
    );
  return (
    <div className="space-y-6">
      <div className="studio-heading">
        <div>
          <p className="eyebrow">YOUR COLLECTION</p>
          <h1>Video library</h1>
          <p>Every idea, preview, and finished video has a home here.</p>
        </div>
        <Button onClick={() => s.patch({ creating: true })}>
          <Plus size={16} />
          Create video
        </Button>
      </div>
      <div className="library-controls">
        <div className="relative max-w-sm w-full">
          <Search size={16} className="absolute left-3 top-3 text-zinc-400" />
          <Input
            className="pl-9 bg-white"
            placeholder="Search this page…"
            aria-label="Search videos"
            value={s.search}
            onChange={(e) => s.patch({ search: e.target.value })}
          />
        </div>
        <div className="flex gap-1">
          <Button
            secondary
            size="icon"
            aria-label="Grid view"
            aria-pressed={s.view === "grid"}
            onClick={() => s.patch({ view: "grid" })}
          >
            <Grid2X2 size={16} />
          </Button>
          <Button
            secondary
            size="icon"
            aria-label="List view"
            aria-pressed={s.view === "list"}
            onClick={() => s.patch({ view: "list" })}
          >
            <List size={16} />
          </Button>
        </div>
      </div>
      <Tabs
        value={s.filter}
        onValueChange={(filter) => s.patch({ filter, offset: 0 })}
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="bg-zinc-100/80 h-10">
            {filters.map(([v, label]) => (
              <TabsTrigger key={v} value={v}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {jobs.length ? (
        s.view === "list" ? (
          <Card className="overflow-hidden py-0">
            <JobTable jobs={jobs} open={(selected) => s.patch({ selected })} />
          </Card>
        ) : (
          <div className="video-card-grid">
            {jobs.map((j, i) => (
              <Card className="video-project-card" key={j.id}>
                <button
                  onClick={() => s.patch({ selected: j.id })}
                  aria-label={`Open ${j.topic}`}
                >
                  <div className={`video-cover cover-${i % 4}`}>
                    <span className="cover-format">
                      {j.format === "short" ? "9:16 SHORT" : "16:9 EXPLAINER"}
                    </span>
                    <Film size={38} strokeWidth={1} />
                    <strong>{j.topic}</strong>
                    <span className="cover-open">
                      <Play size={14} />
                      Open project
                    </span>
                  </div>
                  <div className="video-card-body">
                    <Badge status={j.status} />
                    <h2>{j.topic}</h2>
                    <p>
                      {j.request.selection?.brand?.name ?? "Workspace brand"}
                    </p>
                    <div>
                      <span>{date(j.createdAt)}</span>
                      <ArrowUpRight size={15} />
                    </div>
                  </div>
                </button>
                <div className="px-4 pb-4">
                  <DeleteVideoButton job={j} />
                </div>
              </Card>
            ))}
          </div>
        )
      ) : (
        <Card>
          <Empty
            title="Nothing here yet"
            description="Try another filter or bring a new idea to life."
          >
            <Button onClick={() => s.patch({ creating: true })}>
              <Plus size={16} />
              Create a video
            </Button>
          </Empty>
        </Card>
      )}
      <div className="library-footer border-0 px-0">
        <span>
          {jobs.length} of {s.total} projects
          {s.search ? " · search applies to this page" : ""}
        </span>
        <div className="flex gap-2">
          <Button
            secondary
            disabled={s.offset === 0 || s.loading}
            onClick={() => s.patch({ offset: Math.max(0, s.offset - 50) })}
          >
            Previous
          </Button>
          <Button
            secondary
            disabled={s.offset + 50 >= s.total || s.loading}
            onClick={() => s.patch({ offset: s.offset + 50 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
