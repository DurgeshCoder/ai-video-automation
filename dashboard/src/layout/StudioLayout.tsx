import ThemeToggle from "../components/ThemeToggle";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Clapperboard,
  LayoutDashboard,
  Film,
  Palette,
  LayoutTemplate,
  Zap,
  Plug,
  SlidersHorizontal,
  Plus,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Check,
  ShieldCheck,
} from "lucide-react";
import { useStudio } from "../store/studio";
import { Button } from "../ui";
import { CreateJob, JobDetail } from "../Jobs";
const navigation = [
  { path: "/", label: "Overview", icon: LayoutDashboard, group: "STUDIO" },
  { path: "/videos", label: "Video library", icon: Film },
  { path: "/automations", label: "Automations", icon: Zap },
  {
    path: "/profiles",
    label: "Brands & channels",
    icon: Palette,
    group: "WORKSPACE",
  },
  { path: "/templates", label: "Templates", icon: LayoutTemplate },
  { path: "/settings", label: "Workspace defaults", icon: SlidersHorizontal },
  { path: "/resources", label: "Accounts & media", icon: Plug },
  { path: "/integrations", label: "Integrations", icon: Plug },
];
export default function StudioLayout() {
  const s = useStudio(),
    location = useLocation(),
    [mobile, setMobile] = useState(false);
  useEffect(() => {
    setMobile(false);
    if (location.pathname === "/")
      s.patch({ filter: "", offset: 0, search: "" });
  }, [location.pathname, s.patch]);
  useEffect(() => {
    const run = () => {
      void s.refresh().catch(() => {});
    };
    run();
    const timer = setInterval(run, 5000);
    return () => clearInterval(timer);
  }, [s.filter, s.offset, s.refresh]);
  useEffect(() => {
    if (!s.toast) return;
    const timer = setTimeout(() => s.patch({ toast: "" }), 5000);
    return () => clearTimeout(timer);
  }, [s.toast, s.patch]);
  useEffect(() => {
    document.title = `${navigation.find((n) => n.path === location.pathname)?.label ?? "Page not found"} · AI Video Studio`;
  }, [location.pathname]);
  const title =
    navigation.find((n) => n.path === location.pathname)?.label ?? "Studio";
  return (
    <div className="studio-app">
      <aside className={`studio-sidebar ${mobile ? "is-open" : ""}`}>
        <NavLink to="/" className="studio-wordmark">
          <span>
            <Clapperboard size={20} />
          </span>
          <div>
            Video Studio<small>CREATE SOMETHING GREAT</small>
          </div>
        </NavLink>
        <div className="studio-workspace">
          <span>
            {(s.settings?.generation.channel ?? "Workspace")
              .split(/\s+/)
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div>
            <strong>{s.settings?.generation.channel ?? "Workspace"}</strong>
            <small>Personal workspace</small>
          </div>
        </div>
        <nav aria-label="Main navigation">
          {navigation.map((n) => (
            <div key={n.path}>
              {n.group && <p className="studio-nav-label">{n.group}</p>}
              <NavLink
                end={n.path === "/"}
                to={n.path}
                className={({ isActive }) =>
                  `studio-nav-link ${isActive ? "is-active" : ""}`
                }
                onClick={() => {
                  if (n.path === "/")
                    s.patch({ filter: "", offset: 0, search: "" });
                }}
              >
                <n.icon size={18} />
                <span>{n.label}</span>
                {n.path === "/videos" &&
                  (s.counts.awaiting_audio_approval ?? 0) > 0 && (
                    <b>{s.counts.awaiting_audio_approval}</b>
                  )}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="studio-sidebar-foot">
          <div className="studio-private">
            <ShieldCheck size={18} />
            <div>
              <strong>You’re in control</strong>
              <p>Publishing always needs your approval.</p>
            </div>
          </div>
          <button
            className="studio-account"
            aria-label="Sign out of workspace"
            onClick={s.logout}
          >
            <span className="account-avatar">OP</span>
            <span>
              <strong>Studio operator</strong>
              <small>Private workspace</small>
            </span>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      {mobile && (
        <button
          className="studio-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="studio-main">
        <header className="studio-topbar">
          <div className="flex items-center gap-3">
            <Button
              secondary
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={18} />
            </Button>
            <span className="text-zinc-400 hidden sm:inline">Workspace</span>
            <span className="text-zinc-300 hidden sm:inline">/</span>
            <strong>{title}</strong>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <span className="studio-mode hidden sm:inline-flex">
              {s.integrations?.liveEnabled ? "Live providers" : "Mock mode"}
            </span>
            <Button
              secondary
              size="icon"
              aria-label="Refresh workspace"
              disabled={s.loading}
              onClick={() => void s.refresh().catch(() => {})}
            >
              <RefreshCw
                size={15}
                className={s.loading ? "animate-spin" : ""}
              />
            </Button>
            <Button
              aria-label="Create video"
              onClick={() => s.patch({ creating: true })}
            >
              <Plus size={16} />
              <span className="hidden sm:inline">Create video</span>
            </Button>
          </div>
        </header>
        <main className="studio-content" id="main-content">
          {s.error && (
            <div role="alert" className="error-banner mb-5 justify-between">
              <span>{s.error}</span>
              <button
                aria-label="Dismiss error"
                onClick={() => s.patch({ error: "" })}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <Outlet />
          <footer className="studio-footer">
            <span>AI Video Studio</span>
            <span>Made for ideas that deserve to be seen.</span>
          </footer>
        </main>
      </div>
      {s.toast && (
        <div role="status" className="toast">
          <Check size={16} />
          {s.toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => s.patch({ toast: "" })}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {s.creating && s.settings && s.integrations && (
        <CreateJob
          brands={s.brands}
          channels={s.channels}
          settings={s.settings}
          integrations={s.integrations}
          close={() => s.patch({ creating: false })}
          created={(j) => {
            s.patch({ creating: false, selected: j.id });
            s.notify("Video queued. Audio preview comes first.");
            void s.refresh().catch(() => {});
          }}
        />
      )}
      {s.selected && (
        <JobDetail
          id={s.selected}
          close={() => s.patch({ selected: null })}
          changed={s.refresh}
          notify={s.notify}
        />
      )}
    </div>
  );
}
