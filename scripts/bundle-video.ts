import { buildVideoBundle } from "./video-bundle";

const out = await buildVideoBundle();
console.log(JSON.stringify({ bundled: out }));
