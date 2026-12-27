import {
  accessSync,
  chmodSync,
  cpSync,
  existsSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import {
  COVERAGE_DIRECTORY, ENVIRONMENT_FILE_PREFIX, LAMBDA_DIRECTORY, LAMBDA_STARTUP_FILE, LAMBDA_STARTUP_SCRIPT, MAX_LAMBDA_PACKAGE_BYTES, MAX_LAMBDA_PACKAGE_MIB,
  NEXT_DIRECTORY, PUBLIC_DIRECTORY, STANDALONE_DIRECTORY, STANDALONE_SERVER_FILE, STARTUP_SCRIPT_MODE,
  STATIC_DIRECTORY, WEB_DIRECTORY,
} from "../constants.ts";

export const packageLambda = (webDirectory: string): string => {
  const standaloneDirectory = join(webDirectory, NEXT_DIRECTORY, STANDALONE_DIRECTORY);
  const staticDirectory = join(standaloneDirectory, WEB_DIRECTORY, NEXT_DIRECTORY, STATIC_DIRECTORY);
  const coverageDirectory = join(standaloneDirectory, WEB_DIRECTORY, COVERAGE_DIRECTORY);
  const outputDirectory = join(webDirectory, LAMBDA_DIRECTORY);
  const applicationDirectory = join(outputDirectory, WEB_DIRECTORY);

  accessSync(join(standaloneDirectory, WEB_DIRECTORY, STANDALONE_SERVER_FILE));
  rmSync(outputDirectory, { recursive: true, force: true });
  cpSync(standaloneDirectory, outputDirectory, {
    recursive: true,
    filter: (path) => path !== staticDirectory && path !== coverageDirectory && excludesEnvironmentFiles(path),
    verbatimSymlinks: true,
  });

  const publicDirectory = join(webDirectory, PUBLIC_DIRECTORY);
  if (existsSync(publicDirectory)) {
    cpSync(publicDirectory, join(applicationDirectory, PUBLIC_DIRECTORY), {
      recursive: true,
      filter: excludesEnvironmentFiles,
    });
  }

  writeFileSync(join(outputDirectory, LAMBDA_STARTUP_FILE), LAMBDA_STARTUP_SCRIPT, { mode: STARTUP_SCRIPT_MODE });
  chmodSync(join(outputDirectory, LAMBDA_STARTUP_FILE), STARTUP_SCRIPT_MODE);
  if (getDirectorySize(outputDirectory) > MAX_LAMBDA_PACKAGE_BYTES) {
    throw new Error(`Lambda package exceeds ${MAX_LAMBDA_PACKAGE_MIB} MiB; reduce dependencies before deployment.`);
  }

  return outputDirectory;
};

const excludesEnvironmentFiles = (path: string): boolean =>
  !basename(path).startsWith(ENVIRONMENT_FILE_PREFIX);

const getDirectorySize = (directory: string): number =>
  readdirSync(directory, { withFileTypes: true }).reduce((size, entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return size + getDirectorySize(path);
    }
    return size + (entry.isFile() ? statSync(path).size : 0);
  }, 0);
