/** @jest-environment node */
import { validateRuntimeConfiguration } from "@/server/configuration";
import { register } from "@/instrumentation";

jest.mock("server-only", () => ({}));

it("validates all required runtime settings before accepting requests", () => {
  const original = { ...process.env };
  try {
    process.env.AWS_REGION = "us-west-2";
    process.env.TOURS_TABLE_NAME = "tours";
    process.env.AUTH_PASSWORD_SECRET_ARN = "password";
    process.env.AUTH_SESSION_SECRET_ARN = "session";
    process.env.DAILY_LOCATION_CALL_LIMIT = "500";
    process.env.LOG_LEVEL = "info";
    expect(() => validateRuntimeConfiguration()).not.toThrow();
    delete process.env.AUTH_SESSION_SECRET_ARN;
    expect(() => validateRuntimeConfiguration()).toThrow();
    process.env.AUTH_SESSION_SECRET_ARN = "session";
    process.env.DAILY_LOCATION_CALL_LIMIT = "0";
    expect(() => validateRuntimeConfiguration()).toThrow();
    process.env.DAILY_LOCATION_CALL_LIMIT = "500";
    process.env.LOG_LEVEL = "invalid";
    expect(() => validateRuntimeConfiguration()).toThrow();
  } finally {
    process.env = original;
  }
});

it("checks configuration when the Node server starts, but not during builds", async () => {
  const original = { ...process.env };
  try {
    process.env.NEXT_RUNTIME = "nodejs";
    process.env.NEXT_PHASE = "phase-production-build";
    delete process.env.AUTH_SESSION_SECRET_ARN;
    await expect(register()).resolves.toBeUndefined();
    delete process.env.NEXT_PHASE;
    await expect(register()).rejects.toThrow();
    process.env.NEXT_RUNTIME = "edge";
    await expect(register()).resolves.toBeUndefined();
  } finally {
    process.env = original;
  }
});
