/** @jest-environment node */
import { EventEmitter } from "node:events";
import { IncomingMessage, request as httpRequest } from "node:http";
import type * as Http from "node:http";
import { request as httpsRequest } from "node:https";
import { Socket } from "node:net";
import { requestWebsite, resolveWebsiteAddresses } from "@/server/clients/websites/websiteRequest";
import { createVenueWebsiteClient } from "@/server/clients/websites";

jest.mock("server-only", () => ({}));
const mockLookup = jest.fn<Promise<{ address: string; family: number }[]>, [hostname: string]>();
jest.mock("node:dns/promises", () => ({ lookup: (hostname: string) => mockLookup(hostname) }));
let mockCallback: ((response: IncomingMessage) => void) | undefined;
let mockHandle: (EventEmitter & { end: () => void }) | undefined;
let mockOptions: unknown;
const mockSend = (options: unknown, callback: (response: IncomingMessage) => void) => {
  mockOptions = options;
  mockCallback = callback;
  mockHandle = Object.assign(new EventEmitter(), { end: jest.fn() });
  return mockHandle;
};
jest.mock("node:https", () => ({
  request: jest.fn((options: unknown, callback: (response: IncomingMessage) => void) => mockSend(options, callback)),
}));
jest.mock("node:http", () => ({
  ...jest.requireActual<typeof Http>("node:http"),
  request: jest.fn((options: unknown, callback: (response: IncomingMessage) => void) => mockSend(options, callback)),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockCallback = undefined;
  mockHandle = undefined;
  mockLookup.mockResolvedValue([{ address: "93.184.216.34", family: 4 }]);
});
afterEach(() => { jest.restoreAllMocks(); });

const respond = (status: number | undefined, location?: string) => {
  if (mockCallback === undefined) throw new Error("No request callback");
  const response = new IncomingMessage(new Socket());
  response.statusCode = status;
  response.headers.location = location;
  const destroy = jest.spyOn(response, "destroy");
  mockCallback(response);
  return destroy;
};

it("resolves DNS and reports lookup errors as network failures", async () => {
  await expect(resolveWebsiteAddresses("example.org")).resolves.toEqual(["93.184.216.34"]);
  mockLookup.mockRejectedValueOnce(new Error("DNS failed"));
  await expect(resolveWebsiteAddresses("example.org")).rejects.toThrow("network request failed");
});

it("connects to the pinned public IP while preserving hostname, TLS name and query, without reading the response body", async () => {
  const signal = new AbortController().signal;
  const pending = requestWebsite(new URL("https://example.org/path?q=value"), "93.184.216.34", signal);
  expect(httpsRequest).toHaveBeenCalledWith(expect.objectContaining({
    hostname: "93.184.216.34", servername: "example.org", headers: { Host: "example.org" },
    path: "/path?q=value", method: "GET", signal,
  }), expect.any(Function));
  expect(mockOptions).toEqual(expect.objectContaining({ hostname: "93.184.216.34" }));
  const destroyed = respond(200);
  await expect(pending).resolves.toEqual({ status: 200, location: undefined });
  expect(destroyed).toHaveBeenCalled();
  expect(mockHandle?.end).toHaveBeenCalled();
  const http = requestWebsite(new URL("http://example.org:80"), "93.184.216.34");
  expect(httpRequest).toHaveBeenCalled();
  respond(302, "https://example.org");
  await expect(http).resolves.toEqual({ status: 302, location: "https://example.org" });
});

it("reports missing status and socket errors instead of approving failed connections", async () => {
  const missing = requestWebsite(new URL("https://example.org"), "93.184.216.34");
  respond(undefined);
  await expect(missing).rejects.toThrow("network request failed");
  const failed = requestWebsite(new URL("https://example.org"), "93.184.216.34");
  mockHandle?.emit("error", new Error("TLS failure"));
  await expect(failed).rejects.toThrow("network request failed");
});

it("constructs the production client with native dependencies", async () => {
  const result = createVenueWebsiteClient().check("https://example.org");
  await new Promise<void>((resolve) => { setImmediate(resolve); });
  respond(200);
  await expect(result).resolves.toBe("available");
});
