import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

const base = process.env.API_BASE_URL ?? "http://api:3000";
async function request(url: string, method = "GET", body?: unknown) {
  const response = await fetch(base + url, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.API_TOKEN}`,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return {
    status: response.status,
    data: response.status === 204 ? null : await response.json(),
  };
}
const created = await request("/v1/jobs", "POST", {
  generation: { topic: "How HTTP Works", maxScenes: 3, targetSeconds: 20 },
  storyboardProvider: "mock",
  speechProvider: "mock",
  reviewScript: true,
  config: { templates: { text: "pipeline", comparison: "spotlight" } },
});
assert.equal(created.status, 202);
const id = created.data.id;
async function wait(status: string) {
  for (let i = 0; i < 90; i++) {
    const r = await request(`/v1/jobs/${id}`);
    assert.notEqual(r.data.status, "failed");
    if (r.data.status === status) return r.data;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw Error("Timed out waiting for mock infographic fixture");
}
await wait("awaiting_script_approval");
const sb = (await request(`/v1/jobs/${id}/storyboard`)).data.storyboard;
sb.scenes = [
  {
    id: "pipeline",
    type: "text",
    title: "Request flow",
    narration: "Client sends. Server responds.",
    captionWords: ["Client", "sends.", "Server", "responds."],
    points: ["Client sends", "Server responds"],
    pointCues: ["Client", "Server"],
    variant: "pipeline",
  },
  {
    id: "comparison",
    type: "comparison",
    title: "Request and response",
    narration: "Direction differs.",
    columns: ["Request", "Response"],
    rows: [{ criterion: "Direction", left: "To server", right: "To client" }],
    rowCues: ["Direction"],
    variant: "spotlight",
  },
];
const saved = await request(`/v1/jobs/${id}/storyboard`, "PUT", {
  storyboard: sb,
});
assert.equal(saved.status, 200);
assert.equal(saved.data.storyboard.scenes[0].variant, "pipeline");
assert.equal(saved.data.storyboard.scenes[1].variant, "spotlight");
assert.deepEqual(
  saved.data.storyboard.scenes[0].captionWords,
  sb.scenes[0].captionWords,
);
const wrongCaptions = structuredClone(sb);
wrongCaptions.scenes[0].captionWords = ["Mismatched"];
assert.equal(
  (
    await request(`/v1/jobs/${id}/storyboard`, "PUT", {
      storyboard: wrongCaptions,
    })
  ).status,
  400,
);
const invalid = structuredClone(sb);
invalid.scenes[1].rowCues = ["Not spoken"];
assert.equal(
  (await request(`/v1/jobs/${id}/storyboard`, "PUT", { storyboard: invalid }))
    .status,
  400,
);
assert.equal(
  (await request(`/v1/jobs/${id}/approve-script`, "POST", {})).status,
  202,
);
await wait("awaiting_audio_approval");
assert.equal((await request(`/v1/jobs/${id}`, "DELETE")).status, 204);
await mkdir("output/checks", { recursive: true });
await writeFile(
  "output/checks/infographics.json",
  JSON.stringify(
    {
      passed: true,
      id,
      checks: [
        "New default variants accepted",
        "Both scene variants round-trip",
        "Caption display words round-trip",
        "Mismatched caption counts rejected",
        "Unspoken cues rejected",
        "Mock preview preserves approval gate",
        "Disposable fixture deleted",
      ],
    },
    null,
    2,
  ),
);
console.log("Infographic API checks passed (mock providers only).");
