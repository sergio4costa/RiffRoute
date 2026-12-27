/** @jest-environment node */
import { createItineraryHandler } from "@/server/tours/itineraryApi";
import type { ItineraryLocation } from "@/server/clients";
import { MAX_TOUR_BODY_BYTES } from "@/constants";
import { POST } from "@/app/api/tours/itinerary/route";
import { LocationQuotaExceededError } from "@/server/repositories";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth", () => ({ withAuth: (handler: unknown) => handler }));

const timeZone = jest.fn<ReturnType<ItineraryLocation["timeZone"]>, Parameters<ItineraryLocation["timeZone"]>>();
const road = jest.fn<ReturnType<ItineraryLocation["road"]>, Parameters<ItineraryLocation["road"]>>();
const handler = createItineraryHandler({ timeZone, road });
const post = (body: string, type = "application/json") => handler(new Request("http://localhost/api/tours/itinerary", {
  method: "POST", headers: { "Content-Type": type }, body,
}));

beforeEach(() => {
  jest.clearAllMocks();
  timeZone.mockResolvedValue("America/Los_Angeles");
  road.mockResolvedValue([{ distanceMeters: 100, durationSeconds: 30, legs: [[[-122, 47], [-123, 46]]] }]);
});

it("returns time zones and road geometry from the injected Location client", async () => {
  const zones = await post(JSON.stringify({ type: "zones", items: [{ id: "1", position: [-122, 47] }] }));
  expect(await zones.json()).toEqual({ items: [{ id: "1", timeZone: "America/Los_Angeles" }] });
  const routes = await post(JSON.stringify({
    type: "routes", items: [{ id: "2", origin: [-122, 47], destination: [-123, 46] }],
  }));
  expect(await routes.json()).toEqual({ items: [{ id: "2", road: {
    distanceMeters: 100, durationSeconds: 30, legs: [[[-122, 47], [-123, 46]]],
  } }] });
  expect(road).toHaveBeenCalledWith([-122, 47], [-123, 46], expect.any(AbortSignal));
});

it("reports an unavailable road without inventing a route", async () => {
  road.mockResolvedValue([]);
  const response = await post(JSON.stringify({
    type: "routes", items: [{ id: "2", origin: [-122, 47], destination: [-123, 46] }],
  }));
  expect(await response.json()).toEqual({ items: [{ id: "2", road: null }] });
});

it("rejects malformed, oversized and excessive requests before calling the provider", async () => {
  expect((await POST(new Request("http://localhost/api/tours/itinerary", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{",
  }))).status).toBe(400);
  expect((await post("{}", "text/plain")).status).toBe(415);
  expect((await post("{")).status).toBe(400);
  expect((await post("x".repeat(MAX_TOUR_BODY_BYTES + 1))).status).toBe(400);
  expect((await post(JSON.stringify({ type: "zones", items: [{ id: "1", position: [181, 47] }] }))).status).toBe(400);
  expect((await post(JSON.stringify({ type: "zones", items: Array.from({ length: 6 }, () => ({
    id: "1", position: [-122, 47],
  })) }))).status).toBe(400);
  expect(timeZone).not.toHaveBeenCalled();
});

it("surfaces provider failures without leaking provider details", async () => {
  timeZone.mockRejectedValue(new Error("provider secret"));
  const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  const response = await post(JSON.stringify({ type: "zones", items: [{ id: "1", position: [-122, 47] }] }));
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("provider secret");
  timeZone.mockRejectedValueOnce("provider secret");
  const unexpected = await post(JSON.stringify({ type: "zones", items: [{ id: "1", position: [-122, 47] }] }));
  expect(unexpected.status).toBe(502);
  expect(await unexpected.text()).not.toContain("provider secret");
  expect(log).toHaveBeenCalledWith(expect.stringContaining('"operation":"lookup","errorType":"UnknownError"'));
  log.mockRestore();
});

it("reports an exhausted daily Location quota to the user", async () => {
  timeZone.mockRejectedValue(new LocationQuotaExceededError());
  const response = await post(JSON.stringify({ type: "zones", items: [{ id: "1", position: [-122, 47] }] }));
  expect(response.status).toBe(429);
  expect(await response.text()).toContain("daily");
});

it("propagates unexpected request-stream failures instead of treating them as invalid input", async () => {
  const request = new Request("http://localhost/api/tours/itinerary", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  });
  if (request.body === null) throw new Error("Missing test request stream");
  jest.spyOn(request.body, "getReader").mockImplementation(() => { throw new Error("Stream failed"); });
  await expect(handler(request)).rejects.toThrow("Stream failed");
});
