import { join } from "node:path";
import type { NextConfig } from "next";
import { STANDALONE_DIRECTORY } from "../shared/constants.ts";

const unusedImageDependencies = [
  "../node_modules/sharp/**/*",
  "../node_modules/@img/**/*",
  "../node_modules/@next/safe-image-optimization*/**/*",
];

const nextConfig: NextConfig = {
  output: STANDALONE_DIRECTORY,
  transpilePackages: ["@musicalerias/api-caller", "cockatiel", "iron-session", "iron-webcrypto", "cookie", "uint8array-extras"],
  outputFileTracingRoot: join(__dirname, ".."),
  images: { unoptimized: true },
  outputFileTracingExcludes: {
    "next-server": unusedImageDependencies,
    "/*": unusedImageDependencies,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
};

export default nextConfig;
