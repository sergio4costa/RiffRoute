export const MAX_LAMBDA_PACKAGE_MIB = 240;
export const MAX_LAMBDA_PACKAGE_BYTES = MAX_LAMBDA_PACKAGE_MIB * 1024 * 1024;
export const STARTUP_SCRIPT_MODE = 0o755;
export {
  LAMBDA_DIRECTORY, LAMBDA_STARTUP_FILE, NEXT_DIRECTORY, PUBLIC_DIRECTORY, STANDALONE_DIRECTORY,
  STATIC_DIRECTORY, WEB_DIRECTORY,
} from "../../shared/constants.ts";
export const STANDALONE_SERVER_FILE = "server.js";
export const LAMBDA_STARTUP_SCRIPT =
  `#!/bin/sh\nset -eu\ncd "\${LAMBDA_TASK_ROOT}"\nexec node ${WEB_DIRECTORY}/${STANDALONE_SERVER_FILE}\n`;
export const ENVIRONMENT_FILE_PREFIX = ".env";
export const DUCKDB_MEMORY_LIMIT = "768MB";
export const DUCKDB_THREADS = "2";
export const DUCKDB_HTTP_SETUP = "INSTALL httpfs; LOAD httpfs;";
export const OVERTURE_PLACE_COLLECTION = "place";
export const US_SPATIAL_WINDOWS = {
  contiguous: { east: -66, west: -125, north: 50, south: 24 },
  alaskaWest: { east: -129, west: -180, north: 72, south: 50 },
  alaskaEast: { east: 180, west: 172, north: 72, south: 50 },
  hawaii: { east: -154, west: -180, north: 29, south: 18 },
} as const;
import { WEB_DIRECTORY } from "../../shared/constants.ts";
export const COVERAGE_DIRECTORY = "coverage";

