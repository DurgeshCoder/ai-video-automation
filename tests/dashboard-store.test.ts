import test from "node:test";
import assert from "node:assert/strict";
import { useStudio } from "../dashboard/src/store/studio";
const response = (data: unknown) =>
  new Response(JSON.stringify(data), { status: 200 });
test("logout clears workspace data and ignores late refresh results", async () => {
  const oldFetch = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalThis.fetch = async (url) => {
    await gate;
    const path = String(url);
    return response(
      path.includes("/overview")
        ? { counts: { completed: 9 }, activeAutomations: 1 }
        : { items: [], total: 9 },
    );
  };
  try {
    useStudio.setState({
      logged: true,
      selected: "old-job",
      creating: true,
      search: "Redis",
    });
    const pending = useStudio.getState().refresh();
    useStudio.getState().logout();
    release();
    await pending;
    const s = useStudio.getState();
    assert.equal(s.logged, false);
    assert.equal(s.total, 0);
    assert.equal(s.selected, null);
    assert.equal(s.creating, false);
    assert.equal(s.search, "");
  } finally {
    globalThis.fetch = oldFetch;
    useStudio.getState().logout();
  }
});
test("older filter requests cannot replace the newest result", async () => {
  const oldFetch = globalThis.fetch;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalThis.fetch = async (url) => {
    const path = String(url);
    if (path.includes("/jobs?")) {
      const newer = path.includes("status=completed");
      if (!newer) await gate;
      return response({ items: [], total: newer ? 2 : 99 });
    }
    return response(
      path.includes("/overview")
        ? { counts: {}, activeAutomations: 0 }
        : { items: [] },
    );
  };
  try {
    const older = useStudio.getState().refresh();
    useStudio.getState().patch({ filter: "completed" });
    await useStudio.getState().refresh();
    release();
    await older;
    assert.equal(useStudio.getState().total, 2);
  } finally {
    globalThis.fetch = oldFetch;
    useStudio.getState().logout();
  }
});

test("saved login is revalidated on refresh and invalid credentials are cleared", async () => {
  const { useCredential } = await import("../dashboard/src/store/preferences");
  const oldFetch = globalThis.fetch;
  try {
    useCredential.getState().save("test-only-operator-token");
    globalThis.fetch = async (_url, options) => {
      assert.equal(
        (options?.headers as Record<string, string>).Authorization,
        "Bearer test-only-operator-token",
      );
      return response({});
    };
    await useStudio.getState().restore();
    assert.equal(useStudio.getState().logged, true);
    assert.equal(useStudio.getState().restoring, false);
    globalThis.fetch = async () =>
      new Response('{"error":"unauthorized"}', { status: 401 });
    await assert.rejects(useStudio.getState().refresh());
    assert.equal(useStudio.getState().logged, false);
    assert.equal(useCredential.getState().token, "");
  } finally {
    globalThis.fetch = oldFetch;
    useStudio.getState().logout();
  }
});
test("temporary restore outage retains saved credentials for retry", async () => {
  const { useCredential } = await import("../dashboard/src/store/preferences");
  const oldFetch = globalThis.fetch;
  try {
    useCredential.getState().save("test-only-operator-token");
    globalThis.fetch = async () =>
      new Response('{"error":"service_unavailable"}', { status: 503 });
    await useStudio.getState().restore();
    assert.equal(useStudio.getState().logged, false);
    assert.equal(useStudio.getState().restoring, false);
    assert.equal(useCredential.getState().token, "test-only-operator-token");
  } finally {
    globalThis.fetch = oldFetch;
    useStudio.getState().logout();
  }
});
