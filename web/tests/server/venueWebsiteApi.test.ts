/** @jest-environment node */
import { readFile } from "node:fs/promises";
import { GET } from "@/app/api/venues/websites/route";
import { createWebsiteHandler } from "@/server/venues/websiteApi";
import type { WebsiteCheckStatus } from "@/server/clients/websites";
import { VENUE_RELEASE, type Venue } from "@/features/tours/business";
import { venueFixture as venue } from "../features/tours/venueFixtures";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth", () => ({ withAuth: (handler: unknown) => handler }));
jest.mock("node:fs/promises", () => ({ readFile: jest.fn() }));
jest.mock("@/server/clients/websites", () => ({
  createVenueWebsiteClient: jest.fn(() => ({ check: jest.fn().mockResolvedValue("available") })),
}));

const loadVenues = jest.fn<Promise<readonly Venue[]>, [region: string]>();
const check = jest.fn<Promise<WebsiteCheckStatus>, [value: string, signal: AbortSignal]>();
const handler = createWebsiteHandler({ loadVenues, check });
const request = (query = "region=US-TX&venueId=venue-one") => new Request(`http://localhost/api/venues/websites?${query}`);

beforeEach(() => {
  jest.clearAllMocks();
  loadVenues.mockResolvedValue([venue]);
  check.mockResolvedValue("available");
  jest.mocked(readFile).mockResolvedValue(JSON.stringify({ release: VENUE_RELEASE, region: "US-TX", venues: [venue] }));
  jest.spyOn(process.stderr, "write").mockImplementation(() => true);
});
afterEach(() => { jest.restoreAllMocks(); });

it("checks only deduplicated websites of the requested catalog venue, never user-supplied URLs", async () => {
  loadVenues.mockResolvedValue([{ ...venue, websites: ["https://example.org", "https://broken.example", "https://example.org"] }]);
  check.mockResolvedValueOnce("available").mockResolvedValueOnce("unavailable");
  const response = await handler(request());
  expect(await response.json()).toEqual({ websites: ["https://example.org"], unavailable: 1 });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-RiffRoute-Website-Timeouts")).toBe("0");
  expect(check).toHaveBeenCalledTimes(2);
  expect(check).toHaveBeenCalledWith("https://example.org", expect.any(AbortSignal));
  expect((await handler(request("region=US-TX&venueId=venue-one&url=http://127.0.0.1"))).status).toBe(400);
  expect((await handler(request("region=../private&venueId=venue-one"))).status).toBe(400);
  expect((await handler(request(""))).status).toBe(400);
});

it("reports timeout counts without exposing unverified websites or changing the response body", async () => {
  loadVenues.mockResolvedValue([{ ...venue, websites: ["https://example.org", "https://slow.example"] }]);
  check.mockResolvedValueOnce("available").mockResolvedValueOnce("timeout");
  const response = await handler(request());
  expect(await response.json()).toEqual({ websites: ["https://example.org"], unavailable: 1 });
  expect(response.headers.get("X-RiffRoute-Website-Timeouts")).toBe("1");
});

it("reports missing venues and skips venues without websites", async () => {
  loadVenues.mockResolvedValueOnce([]);
  expect((await handler(request())).status).toBe(404);
  loadVenues.mockResolvedValueOnce([{ ...venue, websites: null }]);
  expect(await (await handler(request())).json()).toEqual({ websites: [], unavailable: 0 });
  expect(check).not.toHaveBeenCalled();
});

it("loads the local release catalog through the route and fails explicitly on corrupt data or check errors", async () => {
  expect(await (await GET(request())).json()).toEqual({ websites: ["https://example.org"], unavailable: 0 });
  expect(readFile).toHaveBeenCalledWith(expect.stringContaining(`/public/overture/venues/${VENUE_RELEASE}/US-TX.json`), "utf8");
  jest.mocked(readFile).mockResolvedValueOnce(JSON.stringify({ release: VENUE_RELEASE, region: "US-CA", venues: [] }));
  expect((await GET(request())).status).toBe(500);
  jest.mocked(readFile).mockResolvedValueOnce("invalid json");
  expect((await GET(request())).status).toBe(500);
  jest.mocked(readFile).mockResolvedValueOnce("{}");
  expect((await GET(request())).status).toBe(500);
  check.mockRejectedValueOnce(new Error("Private details"));
  const failure = await handler(request());
  expect(failure.status).toBe(500);
  expect(await failure.text()).not.toContain("Private details");
  check.mockRejectedValueOnce("Unknown failure");
  expect((await handler(request())).status).toBe(500);
});
