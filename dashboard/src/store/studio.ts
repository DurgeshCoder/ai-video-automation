import { create } from "zustand";
import { useCredential } from "./preferences";
import {
  api,
  ApiError,
  setToken,
  type Job,
  type Settings,
  type Integrations,
  type Automation,
  type BrandProfile,
  type YoutubeChannel,
} from "../api";
interface StudioState {
  logged: boolean;
  restoring: boolean;
  restore: () => Promise<void>;
  loading: boolean;
  error: string;
  toast: string;
  settings: Settings | null;
  integrations: Integrations | null;
  jobs: Job[];
  total: number;
  counts: Record<string, number>;
  activeAutomations: number;
  automations: Automation[];
  brands: BrandProfile[];
  channels: YoutubeChannel[];
  filter: string;
  search: string;
  offset: number;
  view: "grid" | "list";
  creating: boolean;
  selected: string | null;
  login: (token: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
  setSettings: (settings: Settings) => void;
  patch: (
    value: Partial<
      Pick<
        StudioState,
        | "filter"
        | "search"
        | "offset"
        | "view"
        | "creating"
        | "selected"
        | "error"
        | "toast"
      >
    >,
  ) => void;
}
const initial = {
  logged: false,
  restoring: false,
  loading: false,
  error: "",
  toast: "",
  settings: null,
  integrations: null,
  jobs: [],
  total: 0,
  counts: {},
  activeAutomations: 0,
  automations: [],
  brands: [],
  channels: [],
  filter: "",
  search: "",
  offset: 0,
  view: "grid" as const,
  creating: false,
  selected: null,
};
let session = 0,
  request = 0;
export const useStudio = create<StudioState>((set, get) => ({
  ...initial,
  patch: (value) => set(value),
  notify: (toast) => set({ toast }),
  setSettings: (settings) => set({ settings }),
  restore: async () => {
    const token = useCredential.getState().token;
    if (!token) return;
    set({ restoring: true });
    try {
      await get().login(token);
    } finally {
      set({ restoring: false });
    }
  },
  logout: () => {
    session++;
    request++;
    setToken("");
    useCredential.getState().clear();
    useCredential.persist.clearStorage();
    set(initial);
  },
  login: async (token) => {
    const current = ++session;
    setToken(token);
    set({ loading: true, error: "" });
    try {
      const [settings, integrations] = await Promise.all([
        api<Settings>("/settings"),
        api<Integrations>("/integrations"),
      ]);
      if (current !== session) return;
      useCredential.getState().save(token);
      set({ settings, integrations, logged: true });
    } catch (e) {
      if (current === session) {
        setToken("");
        if (e instanceof ApiError && e.status === 401) {
          useCredential.getState().clear();
          useCredential.persist.clearStorage();
        }
        set({ ...initial, error: (e as Error).message });
      }
    } finally {
      if (current === session) set({ loading: false });
    }
  },
  refresh: async () => {
    const current = session,
      latest = ++request;
    const { filter, offset } = get();
    set({ loading: true });
    try {
      const [list, stats, schedules, brands, channels] = await Promise.all([
        api<{ items: Job[]; total: number }>(
          `/jobs?limit=50&offset=${offset}${filter ? `&status=${encodeURIComponent(filter)}` : ""}`,
        ),
        api<{ counts: Record<string, number>; activeAutomations: number }>(
          "/overview",
        ),
        api<{ items: Automation[] }>("/automations"),
        api<{ items: BrandProfile[] }>("/brands"),
        api<{ items: YoutubeChannel[] }>("/channels"),
      ]);
      if (current !== session || latest !== request) return;
      set({
        jobs: list.items,
        total: list.total,
        ...stats,
        automations: schedules.items,
        brands: brands.items,
        channels: channels.items,
        error: "",
      });
    } catch (e) {
      if (current === session && latest === request) {
        if (e instanceof ApiError && e.status === 401) get().logout();
        set({ error: (e as Error).message });
      }
      throw e;
    } finally {
      if (current === session && latest === request) set({ loading: false });
    }
  },
}));
