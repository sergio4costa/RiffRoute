import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { deployHosting } from "../lib/deployment/index.ts";
import { NEXT_DIRECTORY, PUBLIC_DIRECTORY, STATIC_DIRECTORY, WEB_DIRECTORY } from "../../shared/constants.ts";

deployHosting({
  staticAssetsDirectory: resolve(import.meta.dirname, "../..", WEB_DIRECTORY, NEXT_DIRECTORY, STATIC_DIRECTORY),
  catalogDirectory: resolve(import.meta.dirname, "../..", WEB_DIRECTORY, PUBLIC_DIRECTORY, "overture"),
  run: (command, args) => {
    execFileSync(command, args, { stdio: "inherit" });
  },
  read: (command, args) => execFileSync(command, args, { encoding: "utf8" }),
});
