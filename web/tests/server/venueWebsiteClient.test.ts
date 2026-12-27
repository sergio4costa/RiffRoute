/** @jest-environment node */
import { ApiCallTimeoutError } from "@musicalerias/api-caller";
import { VenueWebsiteClient } from "@/server/clients/websites";
import { isPublicWebsiteAddress, parseWebsiteUrl } from "@/server/clients/websites/websiteSafety";
import { HttpNetworkError } from "@/server/infrastructure/http";
import { WEBSITE_CIRCUIT_CACHE_SIZE } from "@/constants";

jest.mock("server-only", () => ({}));

const resolve = jest.fn<Promise<readonly string[]>, [hostname: string]>();
const request = jest.fn<Promise<{ status: number; location: string | undefined }>, [url: URL, address: string, signal?: AbortSignal]>();
let client: VenueWebsiteClient;

beforeEach(() => {
  jest.clearAllMocks();
  client = new VenueWebsiteClient({ resolve, request });
  resolve.mockResolvedValue(["93.184.216.34"]);
  request.mockResolvedValue({ status: 200, location: undefined });
  jest.spyOn(process.stderr, "write").mockImplementation(() => true);
});
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

it.each(["127.0.0.1", "10.1.1.1", "169.254.169.254", "172.16.1.1", "192.168.1.1", "::1", "fc00::1", "::ffff:127.0.0.1", "2001:db8::1", "invalid"])(
  "rejects non-public destination %s", (address) => { expect(isPublicWebsiteAddress(address)).toBe(false); },
);
it.each(["93.184.216.34", "2606:4700:4700::1111"])("allows public destination %s", (address) => {
  expect(isPublicWebsiteAddress(address)).toBe(true);
});

it.each([
  "invalid", "ftp://example.org", "https://user:password@example.org",
  "https://:password@example.org", "http://example.org:8080", "https://example.org:8443",
])(
  "hides unsafe URL %s without sending a request", async (url) => {
    expect(() => parseWebsiteUrl(url)).toThrow();
    await expect(client.check(url)).resolves.toBe("unavailable");
    expect(request).not.toHaveBeenCalled();
  },
);

it("pins the resolved address, follows relative redirects and retains the original website", async () => {
  request.mockResolvedValueOnce({ status: 301, location: "/new" });
  await expect(client.check("https://example.org")).resolves.toBe("available");
  expect(request).toHaveBeenLastCalledWith(new URL("https://example.org/new"), "93.184.216.34", expect.any(AbortSignal));
  await expect(client.check("http://example.org")).resolves.toBe("available");
  await expect(client.check("https://[2606:4700:4700::1111]")).resolves.toBe("available");
  expect(resolve).toHaveBeenLastCalledWith("2606:4700:4700::1111");
});

it("blocks private DNS results and redirect targets before connecting", async () => {
  for (const addresses of [[], ["127.0.0.1"], ["93.184.216.34", "10.1.1.1"]]) {
    resolve.mockResolvedValueOnce(addresses);
    await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  }
  expect(request).not.toHaveBeenCalled();
  request.mockResolvedValueOnce({ status: 302, location: "http://internal.example" });
  resolve.mockResolvedValueOnce(["93.184.216.34"]).mockResolvedValueOnce(["169.254.169.254"]);
  await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  expect(request).toHaveBeenCalledTimes(1);
});

it("hides broken redirects, HTTP failures and network errors without automatic retries", async () => {
  for (const response of [
    { status: 302, location: undefined }, { status: 302, location: "http://[" },
    { status: 404, location: undefined }, { status: 500, location: undefined }, { status: 199, location: undefined },
  ]) {
    request.mockResolvedValueOnce(response);
    await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  }
  request.mockResolvedValue({ status: 301, location: "/" });
  await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  request.mockRejectedValueOnce(new HttpNetworkError(new Error("DNS failed")));
  await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  request.mockRejectedValueOnce(new ApiCallTimeoutError(5000));
  await expect(client.check("https://example.org")).resolves.toBe("timeout");
});

it("cancels stalled checks at the total deadline and propagates caller cancellation and unexpected errors", async () => {
  jest.useFakeTimers();
  let requestSignal: AbortSignal | undefined;
  request.mockImplementationOnce((url, address, signal) => {
    expect(url.hostname).toBe("example.org");
    expect(address).toBe("93.184.216.34");
    requestSignal = signal;
    return new Promise(() => {});
  });
  const pending = client.check("https://example.org");
  await jest.advanceTimersByTimeAsync(5000);
  await expect(pending).resolves.toBe("timeout");
  expect(requestSignal?.aborted).toBe(true);
  const controller = new AbortController();
  controller.abort(new Error("Cancelled"));
  await expect(client.check("https://example.org", controller.signal)).rejects.toThrow("Cancelled");
  request.mockRejectedValueOnce(new Error("Programming failure"));
  await expect(client.check("https://example.org")).rejects.toThrow("Programming failure");
});

it("opens a circuit per hostname after repeated failures and recovers after cooldown", async () => {
  jest.useFakeTimers();
  request.mockRejectedValue(new HttpNetworkError(new Error("offline")));
  for (let index = 0; index < 3; index += 1) {
    await expect(client.check("https://example.org")).resolves.toBe("unavailable");
  }
  await expect(client.check("https://example.org/other")).resolves.toBe("unavailable");
  expect(request).toHaveBeenCalledTimes(3);
  request.mockResolvedValue({ status: 200, location: undefined });
  await expect(client.check("https://other.example")).resolves.toBe("available");
  await jest.advanceTimersByTimeAsync(5000);
  await expect(client.check("https://example.org")).resolves.toBe("available");
  expect(request).toHaveBeenCalledTimes(5);
});

it("bounds hostname circuit state and evicts the least recently used entry", async () => {
  request.mockRejectedValue(new HttpNetworkError(new Error("offline")));
  for (let index = 0; index < 3; index += 1) await client.check("https://old.example");
  request.mockResolvedValue({ status: 200, location: undefined });
  for (let index = 0; index < WEBSITE_CIRCUIT_CACHE_SIZE; index += 1) {
    await client.check(`https://host-${index}.example`);
  }
  await expect(client.check("https://old.example")).resolves.toBe("available");
});
