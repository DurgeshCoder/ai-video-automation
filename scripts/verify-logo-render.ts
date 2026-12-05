import { readFile, mkdir, writeFile } from "node:fs/promises";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderStill } from "@remotion/renderer";
const props = JSON.parse(
  await readFile("output/redis-v4-short.props.json", "utf8"),
);
const check = JSON.parse(await readFile("output/checks/logos.json", "utf8"));
props.config.brand.logo = check.asset.path;
props.config.layout.showLogo = true;
const serveUrl = await bundle({ entryPoint: "src/video/index.ts" }),
  browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE;
await mkdir("output/logo-review", { recursive: true });
for (const [format, id] of [
  ["short", "VideoShort"],
  ["landscape", "VideoLandscape"],
]) {
  const composition = await selectComposition({
    serveUrl,
    id,
    inputProps: props,
    browserExecutable,
  });
  await renderStill({
    serveUrl,
    composition,
    inputProps: props,
    frame: 30,
    output: `output/logo-review/${format}.png`,
    browserExecutable,
  });
}
await writeFile(
  "output/logo-review/props.json",
  JSON.stringify(props, null, 2),
);
console.log("Uploaded logo rendered in both formats");
