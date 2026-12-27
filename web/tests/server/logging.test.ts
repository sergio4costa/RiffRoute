/** @jest-environment node */
import { createLogger, withLogContext } from "@/server/infrastructure/logging";
import { z } from "zod";

jest.mock("server-only", () => ({}));

it("correlates failures within a request without logging error messages", async () => {
  const write = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  try {
    const logger = createLogger("test");
    await withLogContext(async () => {
      logger.error("first", new Error("sensitive details"));
      await Promise.resolve();
      logger.error("second", "invalid error type with details");
      logger.error("third", { message: "private" });
    });

    const schema = z.object({ requestId: z.string(), errorType: z.string() }).passthrough();
    const first = schema.parse(JSON.parse(String(write.mock.calls[0][0])));
    const second = schema.parse(JSON.parse(String(write.mock.calls[1][0])));
    const third = schema.parse(JSON.parse(String(write.mock.calls[2][0])));
    expect(first).toMatchObject({ level: "error", scope: "test", operation: "first", errorType: "Error" });
    expect(first.requestId).toEqual(expect.any(String));
    expect(second).toMatchObject({ requestId: first.requestId, errorType: "UnknownError" });
    expect(third).toMatchObject({ requestId: first.requestId, errorType: "UnknownError" });
    expect(String(write.mock.calls[0][0])).not.toContain("sensitive details");
  } finally {
    write.mockRestore();
  }
});

it("filters messages below the configured level", () => {
  const original = process.env.LOG_LEVEL;
  const write = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  try {
    const logger = createLogger("test");
    process.env.LOG_LEVEL = "warn";
    logger.debug("debug");
    logger.info("info");
    logger.warn("warn");
    logger.error("error", new Error());
    expect(write.mock.calls.map(([record]) => z.object({ level: z.string() }).parse(JSON.parse(String(record))).level))
      .toEqual(["warn", "error"]);
    write.mockClear();
    process.env.LOG_LEVEL = "debug";
    logger.debug("debug");
    logger.info("info");
    expect(write).toHaveBeenCalledTimes(2);
  } finally {
    process.env.LOG_LEVEL = original;
    write.mockRestore();
  }
});
