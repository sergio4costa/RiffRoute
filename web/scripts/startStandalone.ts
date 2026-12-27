import { cpSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { NEXT_DIRECTORY, PUBLIC_DIRECTORY, STANDALONE_DIRECTORY, STANDALONE_SERVER_FILE, STATIC_DIRECTORY, WEB_DIRECTORY } from "./constants.ts";

const webDirectory = resolve(import.meta.dirname, "..");
const applicationDirectory = join(webDirectory, NEXT_DIRECTORY, STANDALONE_DIRECTORY, WEB_DIRECTORY);

cpSync(join(webDirectory, NEXT_DIRECTORY, STATIC_DIRECTORY), join(applicationDirectory, NEXT_DIRECTORY, STATIC_DIRECTORY), {
  recursive: true,
});
const publicDirectory = join(webDirectory, PUBLIC_DIRECTORY);
if (existsSync(publicDirectory)) {
  cpSync(publicDirectory, join(applicationDirectory, PUBLIC_DIRECTORY), { recursive: true });
}

await import(pathToFileURL(join(applicationDirectory, STANDALONE_SERVER_FILE)).href);
