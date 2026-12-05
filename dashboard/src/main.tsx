import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { useStudio } from "./store/studio";
import { useTheme, applyTheme } from "./store/preferences";
import "./style.css";
// Preserve bookmarks from the previous hash-router build.
const legacyRoute = window.location.hash.slice(1);
if (
  [
    "/",
    "/videos",
    "/profiles",
    "/settings",
    "/templates",
    "/integrations",
    "/automations",
    "/brand",
  ].includes(legacyRoute)
) {
  window.history.replaceState(null, "", legacyRoute);
}
applyTheme(useTheme.getState().theme);
useTheme.subscribe((state) => applyTheme(state.theme));
void useStudio.getState().restore();
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
