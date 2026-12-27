import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { MAP_WORKER_FILE, MAP_WORKER_MODULE, PUBLIC_DIRECTORY } from "../src/constants/index.ts";

const require = createRequire(import.meta.url);
const source = require.resolve(MAP_WORKER_MODULE);
const destination = join(import.meta.dirname, "..", PUBLIC_DIRECTORY, MAP_WORKER_FILE);

const worker = await readFile(source, "utf8");
await writeFile(destination, worker.replace(/\n\/\/# sourceMappingURL=maplibre-gl-worker\.mjs\.map\s*$/, "\n"));
