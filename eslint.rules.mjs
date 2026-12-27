export const javascriptRules = {
  "eqeqeq": ["error", "always"],
  "no-console": "error",
  "no-debugger": "error",
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-var": "error",
  "prefer-const": "error",
};

export const projectRules = {
  ...javascriptRules,
  "no-restricted-syntax": [
    "error",
    {
      selector: "FunctionDeclaration",
      message: "Use arrow functions for project function definitions.",
    },
  ],
  "@typescript-eslint/ban-ts-comment": [
    "error",
    { "ts-ignore": true, "ts-expect-error": true, "ts-nocheck": true },
  ],
  "@typescript-eslint/consistent-type-imports": [
    "error",
    { prefer: "type-imports", fixStyle: "inline-type-imports" },
  ],
  "@typescript-eslint/no-explicit-any": "error",
  "@typescript-eslint/no-floating-promises": "error",
  "@typescript-eslint/no-misused-promises": "error",
  "@typescript-eslint/no-unnecessary-type-assertion": "error",
  "@typescript-eslint/no-unused-vars": [
    "error",
    { args: "all", caughtErrors: "all", ignoreRestSiblings: false },
  ],
};

export const constantsRules = {
  "no-magic-numbers": [
    "error",
    { ignore: [-1, 0, 1], ignoreArrayIndexes: true, detectObjects: true, enforceConst: true },
  ],
};
