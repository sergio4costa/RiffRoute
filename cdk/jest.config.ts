import type { Config } from "jest";

const config: Config = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
  modulePathIgnorePatterns: ["<rootDir>/cdk.out/"],
  transform: {
    "^.+\\.ts$": [
      "@swc/jest",
      { jsc: { parser: { syntax: "typescript" }, target: "es2022" } },
    ],
  },
  collectCoverageFrom: ["lib/**/*.ts", "config/**/*.ts", "!**/*.d.ts"],
  coverageProvider: "v8",
  collectCoverage: true,
  coverageReporters: ["text", "html", "lcovonly", "json-summary"],
  coverageThreshold: {
    global: { statements: 100, branches: 100, functions: 100, lines: 100 },
  },
};

export default config;
