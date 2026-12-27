import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

const config: Config = {
  testEnvironment: "<rootDir>/tests/JsdomEnvironment.ts",
  testMatch: ["<rootDir>/tests/**/*.test.{ts,tsx}"],
  modulePathIgnorePatterns: ["<rootDir>/.lambda/", "<rootDir>/.next/"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^maplibre-gl$": "<rootDir>/tests/mocks/maplibre.ts",
  },
  coverageProvider: "v8",
  collectCoverage: true,
  coverageReporters: ["text", "html", "lcovonly", "json-summary"],
  collectCoverageFrom: [
    "src/**/*.{ts,tsx}",
    "!src/**/*.d.ts",
    "scripts/lambda/**/*.ts",
  ],
  coverageThreshold: {
    global: {
      statements: 99,
      branches: 99,
      functions: 99,
      lines: 99,
    },
  },
};

export default createJestConfig(config);
