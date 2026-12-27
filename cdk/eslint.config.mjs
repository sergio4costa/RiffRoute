import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";
import { constantsRules, javascriptRules, projectRules } from "../eslint.rules.mjs";

const typescriptFiles = ["**/*.ts"];

const config = defineConfig([
  {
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
    files: ["bin/**/*.ts", "lib/**/*.ts", "config/**/*.ts"],
    ignores: ["config/constants.ts"],
    rules: constantsRules,
  },
  globalIgnores(["cdk.out/**", "coverage/**"]),
]);

export default config;
