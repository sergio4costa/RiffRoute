import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import tseslint from "typescript-eslint";
import { constantsRules, javascriptRules, projectRules } from "../eslint.rules.mjs";

const typescriptFiles = ["**/*.{ts,tsx,mts}"];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: {
      next: { rootDir: import.meta.dirname },
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
    rules: javascriptRules,
  },
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: typescriptFiles,
  })),
  {
    files: typescriptFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: projectRules,
  },
  {
    files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts"],
    ignores: ["src/constants/**", "scripts/constants.ts"],
    rules: {
      ...constantsRules,
      "no-restricted-syntax": [
        ...projectRules["no-restricted-syntax"],
        {
          selector: 'Literal[value="zones"], Literal[value="routes"], Literal[value="Content-Type"], Literal[value="Cache-Control"], Literal[value="application/json"], Literal[value="no-store"]',
          message: "Use the shared itinerary or HTTP constant.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    ".lambda/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
    "public/maplibre-worker.mjs",
  ]),
]);

export default eslintConfig;
