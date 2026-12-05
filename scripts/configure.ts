import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { options, loadRenderData } from "./options";
const { values } = options();
const data = await loadRenderData(values.input, values.config);
const output = values.output ?? "public/preview.prepared.json";
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, JSON.stringify(data, null, 2));
console.log(`Validated preview props: ${output}`);
