import Resources from "./pages/Resources";
import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { useStudio } from "./store/studio";
import StudioLayout from "./layout/StudioLayout";
import Overview from "./pages/Overview";
import Library from "./pages/Library";
import Login from "./pages/Login";
import Profiles from "./Profiles";
import { Settings, IntegrationsPage } from "./Settings";
import Automations from "./Automations";
function WorkspacePage({
  page,
}: {
  page: "profiles" | "settings" | "templates" | "integrations" | "automations";
}) {
  const s = useStudio();
  if (!s.settings || !s.integrations) return null;
  switch (page) {
    case "profiles":
      return (
        <Profiles
          brands={s.brands}
          channels={s.channels}
          settings={s.settings}
          refresh={s.refresh}
          notify={s.notify}
        />
      );
    case "settings":
    case "templates":
      return (
        <Settings
          key={page}
          value={s.settings}
          onSave={s.setSettings}
          notify={s.notify}
          tab={page === "settings" ? "brand" : "templates"}
        />
      );
    case "integrations":
      return (
        <IntegrationsPage
          value={s.integrations}
          settings={s.settings}
          onSave={s.setSettings}
          notify={s.notify}
        />
      );
    case "automations":
      return (
        <Automations
          brands={s.brands}
          channels={s.channels}
          items={s.automations}
          settings={s.settings}
          refresh={s.refresh}
          notify={s.notify}
          openJob={(selected) => s.patch({ selected })}
        />
      );
  }
}
export default function App() {
  const logged = useStudio((s) => s.logged);
  const restoring = useStudio((s) => s.restoring);
  if (restoring)
    return (
      <div role="status" className="session-restoring">
        Restoring your workspace…
      </div>
    );
  return (
    <BrowserRouter>
      {logged ? (
        <Routes>
          <Route element={<StudioLayout />}>
            <Route index element={<Overview />} />
            <Route path="resources" element={<Resources />} />
            <Route path="videos" element={<Library />} />
            {(
              [
                "profiles",
                "settings",
                "templates",
                "integrations",
                "automations",
              ] as const
            ).map((page) => (
              <Route
                key={page}
                path={page}
                element={<WorkspacePage page={page} />}
              />
            ))}
            <Route path="brand" element={<Navigate to="/settings" replace />} />
            <Route
              path="*"
              element={
                <div className="py-20 text-center">
                  <h1 className="text-2xl font-semibold">Page not found</h1>
                  <Link className="text-link mt-4" to="/">
                    Back to overview
                  </Link>
                </div>
              }
            />
          </Route>
        </Routes>
      ) : (
        <Login />
      )}
    </BrowserRouter>
  );
}
