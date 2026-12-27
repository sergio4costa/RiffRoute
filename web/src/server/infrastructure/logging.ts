import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { LOG_LEVEL_PRIORITY } from "@/constants";
import { getLoggingConfiguration } from "../configuration";

const requestContext = new AsyncLocalStorage<string>();

export const withLogContext = <T>(operation: () => T): T => requestContext.run(randomUUID(), operation);

type LogLevel = keyof typeof LOG_LEVEL_PRIORITY;

export const createLogger = (scope: string) => {
  const write = (level: LogLevel, operation: string, errorType?: string): void => {
    if (LOG_LEVEL_PRIORITY[level] < LOG_LEVEL_PRIORITY[getLoggingConfiguration().level]) return;
    process.stderr.write(`${JSON.stringify({
      level, scope, operation, ...(errorType === undefined ? {} : { errorType }), requestId: requestContext.getStore(),
    })}\n`);
  };
  return {
    debug: (operation: string): void => { write("debug", operation); },
    info: (operation: string): void => { write("info", operation); },
    warn: (operation: string): void => { write("warn", operation); },
    error: (operation: string, issue: unknown): void => {
      const name = typeof issue === "string" ? issue : issue instanceof Error ? issue.name : "UnknownError";
      const errorType = /^[A-Za-z][A-Za-z0-9._-]{0,79}$/.test(name) ? name : "UnknownError";
      write("error", operation, errorType);
    },
  };
};
