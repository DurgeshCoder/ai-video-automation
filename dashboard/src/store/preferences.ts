import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";
// Browser storage may be unavailable in private/embedded environments.
export function browserStorage(
  kind: "sessionStorage" | "localStorage",
): StateStorage {
  return {
    getItem: (key) => {
      try {
        return window[kind].getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      try {
        window[kind].setItem(key, value);
      } catch {
        /* Memory-only fallback. */
      }
    },
    removeItem: (key) => {
      try {
        window[kind].removeItem(key);
      } catch {
        /* Storage disabled. */
      }
    },
  };
}
interface CredentialState {
  token: string;
  save: (token: string) => void;
  clear: () => void;
}
export const useCredential = create<CredentialState>()(
  persist(
    (set) => ({
      token: "",
      save: (token) => set({ token }),
      clear: () => set({ token: "" }),
    }),
    {
      name: "studio-session",
      storage: createJSONStorage(() => browserStorage("sessionStorage")),
      partialize: ({ token }) => ({ token }),
      merge: (saved, current) => ({
        ...current,
        token:
          typeof (saved as CredentialState)?.token === "string"
            ? (saved as CredentialState).token
            : "",
      }),
    },
  ),
);
interface ThemeState {
  theme: "light" | "dark";
  toggle: () => void;
}
export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "dark",
      toggle: () =>
        set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
    }),
    {
      name: "studio-theme",
      storage: createJSONStorage(() => browserStorage("localStorage")),
      partialize: ({ theme }) => ({ theme }),
      merge: (saved, current) => ({
        ...current,
        theme: (saved as ThemeState)?.theme === "light" ? "light" : "dark",
      }),
    },
  ),
);
export function applyTheme(theme: ThemeState["theme"]) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}
