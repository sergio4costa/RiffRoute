/** @jest-environment node */
import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { ApiCallTimeoutError, BrokenCircuitError } from "@musicalerias/api-caller";
import {
  ApiTransport, HttpNetworkError, HttpStatusError, isTransientFailure, type ClientDiagnostics,
} from "../../../../src/server/infrastructure/http";
import { transportSettings } from "../../clients/fixtures";

jest.mock("server-only", () => ({}));

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("Reused API caller transport", () => {
  it("classifies transient failures without retrying authentication or schema errors", () => {
    for (const error of [
      new HttpStatusError(503), new ApiCallTimeoutError(100), new HttpNetworkError(new TypeError()),
      Object.assign(new Error("Busy"), { name: "ThrottlingException" }),
    ]) expect(isTransientFailure(error)).toBe(true);
    for (const error of [
      new HttpStatusError(403), new Error("Invalid input"), new TypeError("Invalid parameter"), "Unknown",
    ]) expect(isTransientFailure(error)).toBe(false);
  });

  it.each([
    { retry: { ...transportSettings.retry, maxDelay: 1 } },
    { retry: { ...transportSettings.retry, budget: 50 } },
    { retry: { ...transportSettings.retry, maxDelay: 501 } },
  ])("rejects policies whose attempts and delays cannot fit the total budget", ({ retry }) => {
    expect(() => new ApiTransport("website", {
      ...transportSettings, retry,
    }, jest.fn<ClientDiagnostics>())).toThrow("must fit within the total call budget");
  });

  it("cancels the real transport when an attempt exceeds its deadline", async () => {
    jest.useFakeTimers();
    let requestSignal: AbortSignal | undefined;
    const operation = jest.fn<(signal?: AbortSignal) => Promise<never>>((signal) => {
      requestSignal = signal;
      return new Promise(() => {});
    });
    const transport = new ApiTransport("website", transportSettings, jest.fn<ClientDiagnostics>());
    const result = expect(transport.call("deadline", operation, undefined, false))
      .rejects.toBeInstanceOf(ApiCallTimeoutError);
    await jest.advanceTimersByTimeAsync(transportSettings.timeout);
    await result;
    expect(requestSignal?.aborted).toBe(true);
  });

  it("stops retries at the total budget even when the provider asks for more attempts", async () => {
    jest.useFakeTimers();
    const operation = jest.fn<() => Promise<never>>()
      .mockRejectedValue(new HttpStatusError(503));
    const transport = new ApiTransport("website", {
      ...transportSettings,
      retry: { ...transportSettings.retry, attempts: 10, delay: 100, maxDelay: 100, budget: 150 },
    }, jest.fn<ClientDiagnostics>());
    jest.spyOn(Math, "random").mockReturnValue(1 - Number.EPSILON);
    const result = expect(transport.call("budget", operation, undefined, true))
      .rejects.toBeInstanceOf(ApiCallTimeoutError);
    await jest.advanceTimersByTimeAsync(150);
    await result;
    expect(operation).toHaveBeenCalledTimes(2);
    jest.restoreAllMocks();
  });

  it("propagates cancellation promptly without retrying or reporting a provider failure", async () => {
    const controller = new AbortController();
    const operation = jest.fn<(signal?: AbortSignal) => Promise<never>>()
      .mockImplementation(() => new Promise(() => {}));
    const diagnostics = jest.fn<ClientDiagnostics>();
    const transport = new ApiTransport("website", transportSettings, diagnostics);
    const pending = transport.call("cancel", operation, controller.signal, true);
    const reason = new Error("Caller cancelled");
    const result = expect(pending).rejects.toBe(reason);
    controller.abort(reason);
    await result;
    expect(operation).toHaveBeenCalledTimes(1);
    expect(diagnostics).not.toHaveBeenCalled();
    const signal = operation.mock.calls[0][0];
    expect(signal?.aborted).toBe(true);
  });

  it("does not retry before Retry-After when the server delay exceeds the budget", async () => {
    jest.useFakeTimers();
    const operation = jest.fn<() => Promise<never>>()
      .mockRejectedValue(new HttpStatusError(503, 1_000));
    const transport = new ApiTransport("website", transportSettings, jest.fn<ClientDiagnostics>());
    const result = expect(transport.call("retry-after", operation, undefined, true))
      .rejects.toBeInstanceOf(ApiCallTimeoutError);
    await jest.advanceTimersByTimeAsync(499);
    expect(operation).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await result;
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("retries classified SDK throttling without multiplying transport attempts", async () => {
    jest.useFakeTimers();
    const operation = jest.fn<() => Promise<string>>()
      .mockRejectedValueOnce(Object.assign(new Error("Busy"), { name: "ThrottlingException" }))
      .mockResolvedValue("Available");
    const transport = new ApiTransport("location", transportSettings, jest.fn<ClientDiagnostics>());
    const result = expect(transport.call("sdk-retry", operation, undefined, true))
      .resolves.toBe("Available");
    await jest.advanceTimersByTimeAsync(2);
    await result;
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("keeps circuits isolated by provider and recovers after the cooldown", async () => {
    jest.useFakeTimers();
    const settings = {
      ...transportSettings, circuitBreaker: { failures: 1, cooldown: 50 },
    };
    const operation = jest.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new HttpStatusError(503)).mockResolvedValue("Recovered");
    const website = new ApiTransport("website", settings, jest.fn<ClientDiagnostics>());
    const location = new ApiTransport("location", settings, jest.fn<ClientDiagnostics>());
    await expect(website.call("circuit", operation, undefined, false)).rejects.toBeInstanceOf(HttpStatusError);
    await expect(website.call("circuit", operation, undefined, false)).rejects.toBeInstanceOf(BrokenCircuitError);
    await expect(location.call("independent", () => Promise.resolve("Available"), undefined, false)).resolves.toBe("Available");
    await jest.advanceTimersByTimeAsync(50);
    await expect(website.call("circuit", operation, undefined, false)).resolves.toBe("Recovered");
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("preserves non-Error failures without logging request data", async () => {
    const diagnostics = jest.fn<ClientDiagnostics>();
    const transport = new ApiTransport("location", transportSettings, diagnostics);
    const operation = jest.fn<() => Promise<never>>().mockRejectedValue("sensitive provider response");
    await expect(transport.call(
      "unknown", operation, undefined, false,
    )).rejects.toBe("sensitive provider response");
    expect(diagnostics).toHaveBeenCalledWith({
      provider: "location", operation: "unknown", errorType: "UnknownError",
    });
  });
});
