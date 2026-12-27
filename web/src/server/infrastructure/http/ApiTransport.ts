import {
  ApiCaller, ApiCallTimeoutError, type ApiCallOptions,
} from "@musicalerias/api-caller";
import { transportConfigurationSchema, type TransportConfiguration } from "./configuration";
import { type EXTERNAL_PROVIDER, IDEMPOTENT_RETRY_SAFETY, TRANSIENT_ERROR_NAMES, TRANSIENT_STATUS_CODES } from "@/constants";

export interface ClientDiagnostic {
  readonly provider: (typeof EXTERNAL_PROVIDER)[keyof typeof EXTERNAL_PROVIDER];
  readonly operation: string;
  readonly errorType: string;
}

export type ClientDiagnostics = (event: ClientDiagnostic) => void;

export class HttpStatusError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | undefined;

  constructor(status: number, retryAfterMs?: number) {
    super(`Provider returned HTTP ${status}.`);
    this.name = "HttpStatusError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export class HttpNetworkError extends Error {
  constructor(cause: unknown) {
    super("Provider network request failed.", { cause });
    this.name = "HttpNetworkError";
  }
}

export const isTransientFailure = (error: unknown): boolean => {
  if (error instanceof HttpStatusError) return TRANSIENT_STATUS_CODES.has(error.status);
  return error instanceof ApiCallTimeoutError || error instanceof HttpNetworkError
    || (error instanceof Error && TRANSIENT_ERROR_NAMES.has(error.name));
};

export class ApiTransport {
  private readonly caller = new ApiCaller();
  private readonly settings: TransportConfiguration;
  private readonly provider: ClientDiagnostic["provider"];
  private readonly diagnostics: ClientDiagnostics;

  constructor(
    provider: ClientDiagnostic["provider"], settings: unknown, diagnostics: ClientDiagnostics,
  ) {
    this.provider = provider;
    this.settings = transportConfigurationSchema.parse(settings);
    this.diagnostics = diagnostics;
  }

  readonly call = async <T>(
    operationName: string,
    operation: (signal?: AbortSignal) => Promise<T>,
    signal: AbortSignal | undefined,
    retry: boolean,
  ): Promise<T> => {
    const options: ApiCallOptions = {
      timeout: this.settings.timeout,
      signal,
      circuitBreaker: {
        ...this.settings.circuitBreaker, shouldCountFailure: isTransientFailure,
      },
      ...(retry ? {
        retry: {
          ...this.settings.retry,
          safety: IDEMPOTENT_RETRY_SAFETY,
          shouldRetry: isTransientFailure,
          getRetryAfterMs: (error: unknown) => error instanceof HttpStatusError
            ? error.retryAfterMs : undefined,
        },
      } : {}),
    };
    try {
      return await this.caller.call(operation, options);
    } catch (error) {
      if (!signal?.aborted) {
        this.diagnostics({
          provider: this.provider, operation: operationName,
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
      }
      throw error;
    }
  };
}
