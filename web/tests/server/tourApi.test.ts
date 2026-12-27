/** @jest-environment node */
import { beforeEach, describe, expect, it } from "@jest/globals";
import { DELETE, GET, POST } from "@/app/api/tours/route";
import { deleteTour as deleteTourClient } from "@/features/tours/services";
import { getToursRepository, LocationQuotaExceededError, TourConflictError, type ToursRepository } from "@/server/repositories";
import { itineraryLocation } from "@/server/tours/location";
import { verifyItinerary } from "@/server/tours/verifyItinerary";
import { MAX_TOUR_BODY_BYTES } from "@/constants";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth", () => ({ withAuth: (handler: unknown) => handler }));
jest.mock("@/server/repositories", () => ({
  getToursRepository: jest.fn(),
  TourConflictError: class TourConflictError extends Error {},
  LocationQuotaExceededError: class LocationQuotaExceededError extends Error {
    constructor() { super("Daily quota reached"); }
  },
}));

const id = "7032321a-853f-484d-b48c-766c85cb403f";
const input = {
  name: "Tour", startDate: "2027-01-01", endDate: "2027-01-03",
  desiredEvents: 2, consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 },
};
const draft = { input, dates: ["2027-01-01", "2027-01-03"] };
const record = { id, version: 1, updatedAt: "2027-01-01T00:00:00.000Z", ...draft };
const list = jest.fn<ReturnType<ToursRepository["list"]>, Parameters<ToursRepository["list"]>>();
const save = jest.fn<ReturnType<ToursRepository["save"]>, Parameters<ToursRepository["save"]>>();
const remove = jest.fn<ReturnType<ToursRepository["delete"]>, Parameters<ToursRepository["delete"]>>();
const mockedRepository = jest.mocked(getToursRepository);
const post = (body: string, type = "application/json") => POST(new Request("http://localhost/api/tours", {
  method: "POST", headers: { "Content-Type": type }, body,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockedRepository.mockReturnValue({ list, save, delete: remove, reserveLocationCall: jest.fn() });
});

describe("Tour API", () => {
  it("lists shared tours and validates pagination before querying", async () => {
    list.mockResolvedValue({ tours: [record] });
    const response = await GET(new Request(`http://localhost/api/tours?cursor=${id}`));
    expect(await response.json()).toEqual({ tours: [record] });
    expect(list).toHaveBeenCalledWith(id);
    expect((await GET(new Request("http://localhost/api/tours?cursor=bad"))).status).toBe(400);
    expect((await GET(new Request("http://localhost/api/tours?x=1"))).status).toBe(400);
  });

  it("saves validated dates and reports conflicts instead of overwriting", async () => {
    save.mockResolvedValueOnce(record).mockRejectedValueOnce(new TourConflictError());
    const body = JSON.stringify({ id, version: 0, ...draft });
    expect((await post(body)).status).toBe(201);
    expect(save).toHaveBeenCalledWith(id, 0, draft);
    const conflict = await post(JSON.stringify({ id, version: 1, ...draft }));
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: "" });
    save.mockResolvedValueOnce({ ...record, version: 2 });
    expect((await post(JSON.stringify({ id, version: 1, ...draft }))).status).toBe(200);
  });

  it("rejects the obsolete capacity field without persisting a tour", async () => {
    const response = await post(JSON.stringify({ id, version: 1, ...draft, input: { ...input, venueCapacity: 100 } }));
    expect(response.status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves undated candidate drafts and rejects invalid candidates and event limits", async () => {
    const city = { id: "houston", label: "Houston, TX", region: "US-TX", longitude: -95.4, latitude: 29.7 };
    const candidate = { id: "venue", name: "Hall", cityId: city.id, city: city.label,
      region: city.region, longitude: -95.4, latitude: 29.7 };
    const candidateDraft = { input: { ...input, area: { type: "cities" as const, cities: [city.label], locations: [city] } },
      dates: [], candidates: [candidate] };
    save.mockResolvedValueOnce({ ...record, ...candidateDraft });
    expect((await post(JSON.stringify({ id, version: 0, ...candidateDraft }))).status).toBe(201);
    expect(save).toHaveBeenCalledWith(id, 0, candidateDraft);
    expect((await post(JSON.stringify({ id, version: 0, ...candidateDraft, candidates: [{ ...candidate, latitude: 91 }] }))).status).toBe(400);
    expect((await post(JSON.stringify({ id, version: 0, ...candidateDraft, input: { ...candidateDraft.input, consecutiveEvents: 3 } }))).status).toBe(400);
  });

  it("verifies route and time-zone data independently before persisting an itinerary", async () => {
    const city = { id: "seattle", label: "Seattle, WA", region: "US-WA", longitude: -122, latitude: 47 };
    const hall = { id: "hall", name: "Hall", cityId: city.id, city: city.label,
      region: city.region, longitude: -122, latitude: 47 };
    const club = { ...hall, id: "club", name: "Club", longitude: -123 };
    const first = "10000000-0000-4000-8000-000000000001";
    const second = "10000000-0000-4000-8000-000000000002";
    const itinerary = {
      events: [
        { id: first, candidateId: hall.id, startsAt: "2027-01-02T04:00:00.000Z",
          timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true },
        { id: second, candidateId: club.id, startsAt: "2027-01-03T04:00:00.000Z",
          timeZone: "America/Los_Angeles", durationMinutes: 120, booked: false },
      ],
      legs: [{ fromEventId: first, toEventId: second, roadDurationSeconds: 0, roadDistanceMeters: 0, mode: "road" as const }],
      flightOverheadMinutes: 120,
    };
    const candidateDraft = { input: { ...input, area: { type: "cities" as const, cities: [city.label], locations: [city] } },
      dates: ["2027-01-01", "2027-01-02"], candidates: [hall, club], itinerary };
    const zone = jest.spyOn(itineraryLocation, "timeZone").mockResolvedValue("America/Los_Angeles");
    const road = jest.spyOn(itineraryLocation, "road").mockResolvedValue([
      { distanceMeters: 200_000, durationSeconds: 3_600, legs: [[[-122, 47], [-123, 47]]] },
    ]);
    await expect(verifyItinerary({ ...candidateDraft, candidates: undefined }, itineraryLocation, new AbortController().signal))
      .rejects.toThrow("venue that is no longer selected");
    expect(zone).not.toHaveBeenCalled();
    expect(road).not.toHaveBeenCalled();
    save.mockResolvedValueOnce({ ...record, ...candidateDraft });
    expect((await post(JSON.stringify({ id, version: 1, ...candidateDraft }))).status).toBe(200);
    expect(save.mock.calls[0][2].itinerary?.legs[0]).toMatchObject({
      roadDurationSeconds: 3_600, roadDistanceMeters: 200_000,
    });
    road.mockResolvedValueOnce([{ distanceMeters: 200_000, durationSeconds: 100_000, legs: [[[-122, 47], [-123, 47]]] }]);
    expect((await post(JSON.stringify({ id, version: 1, ...candidateDraft }))).status).toBe(400);
    expect(save).toHaveBeenCalledTimes(1);
    road.mockResolvedValueOnce([]);
    expect((await post(JSON.stringify({ id, version: 1, ...candidateDraft }))).status).toBe(400);
    expect(save).toHaveBeenCalledTimes(1);
    road.mockRejectedValueOnce(new Error("provider secret"));
    const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
    const response = await post(JSON.stringify({ id, version: 1, ...candidateDraft }));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("provider secret");
    expect(save).toHaveBeenCalledTimes(1);
    road.mockRejectedValueOnce("provider secret");
    const unexpected = await post(JSON.stringify({ id, version: 1, ...candidateDraft }));
    expect(unexpected.status).toBe(502);
    expect(await unexpected.text()).not.toContain("provider secret");
    expect(log).toHaveBeenCalledWith(expect.stringContaining('"operation":"verify","errorType":"UnknownError"'));
    expect(save).toHaveBeenCalledTimes(1);
    zone.mockRejectedValueOnce(new LocationQuotaExceededError());
    const exhausted = await post(JSON.stringify({ id, version: 1, ...candidateDraft }));
    expect(exhausted.status).toBe(429);
    expect(await exhausted.json()).toEqual({ error: "Daily quota reached" });
    expect(save).toHaveBeenCalledTimes(1);
    zone.mockResolvedValueOnce("Invalid/Timezone");
    expect((await post(JSON.stringify({ id, version: 1, ...candidateDraft }))).status).toBe(502);
    expect(save).toHaveBeenCalledTimes(1);
    const controller = new AbortController();
    let started = () => {};
    const ready = new Promise<void>((resolve) => { started = resolve; });
    zone.mockImplementation((...[, signal]) => {
      const task = Promise.withResolvers<string>();
      started();
      signal.addEventListener("abort", () => { task.reject(new Error("Cancelled")); }, { once: true });
      return task.promise;
    });
    const pending = POST(new Request("http://localhost/api/tours", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, version: 1, ...candidateDraft }), signal: controller.signal,
    }));
    await ready;
    controller.abort();
    expect((await pending).status).toBe(502);
    expect(save).toHaveBeenCalledTimes(1);
    log.mockRestore();
    zone.mockRestore();
    road.mockRestore();
  });

  it("accepts a large valid itinerary while deduplicating repeated-venue lookups", async () => {
    const city = { id: "seattle", label: "Seattle, WA", region: "US-WA", longitude: -122, latitude: 47 };
    const hall = { id: "hall", name: "Hall", cityId: city.id, city: city.label,
      region: city.region, longitude: city.longitude, latitude: city.latitude };
    const firstDate = Date.parse("2027-01-01T20:00:00.000Z");
    const events = [...Array<undefined>(200).keys()].map((index) => {
      const localTime = firstDate + (index + Math.floor(index / 5) * 2) * 86_400_000;
      return {
        id: `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`, candidateId: hall.id,
        startsAt: new Date(localTime + 8 * 3_600_000).toISOString(),
        timeZone: "America/Los_Angeles", durationMinutes: 120, booked: false,
      };
    });
    const legs = events.slice(1).map((event, index) => ({
      fromEventId: events[index].id, toEventId: event.id, roadDurationSeconds: 0, roadDistanceMeters: 0, mode: "road",
    }));
    const dates = events.map((event) => {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles",
        year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(event.startsAt));
      const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((value) => value.type === type)?.value;
      return `${part("year")}-${part("month")}-${part("day")}`;
    });
    const candidateDraft = {
      input: { ...input, endDate: "2027-12-31", desiredEvents: events.length, consecutiveEvents: 5, restDays: 2,
        area: { type: "cities", cities: [city.label], locations: [city] } },
      dates, candidates: [hall], itinerary: { events, legs, flightOverheadMinutes: 120 },
    };
    const body = JSON.stringify({ id, version: 1, ...candidateDraft });
    expect(Buffer.byteLength(body)).toBeGreaterThan(32_768);
    const zone = jest.spyOn(itineraryLocation, "timeZone").mockResolvedValue("America/Los_Angeles");
    const road = jest.spyOn(itineraryLocation, "road");
    save.mockImplementationOnce((savedId, version, value) => Promise.resolve({
      ...value, id: savedId, version: version + 1, updatedAt: record.updatedAt,
    }));
    expect((await post(body)).status).toBe(200);
    expect(zone).toHaveBeenCalledTimes(1);
    expect(road).not.toHaveBeenCalled();
    zone.mockRestore();
    road.mockRestore();
  });

  it("rejects malformed, oversized, invalid and non-JSON writes", async () => {
    expect((await post("{}", "text/plain")).status).toBe(415);
    expect((await post("{")).status).toBe(400);
    expect((await post("x".repeat(MAX_TOUR_BODY_BYTES + 1))).status).toBe(400);
    expect((await post(JSON.stringify({ id, version: 0, ...draft, dates: ["2028-01-01"] }))).status).toBe(400);
    expect((await post(JSON.stringify({ id, version: 0, ...draft, input: { ...input, venueCapacityRange: { min: 201, max: 200 } } }))).status).toBe(400);
    expect((await post(JSON.stringify({ id, version: 0, ...draft, input: { ...input, consecutiveEvents: 5, restDays: 1 } }))).status).toBe(400);
    expect((await POST(new Request("http://localhost/api/tours", {
      method: "POST", headers: { "Content-Type": "application/json" },
    }))).status).toBe(400);
    expect(save).not.toHaveBeenCalled();
  });

  it("rejects the obsolete DELETE body format without deleting a tour", async () => {
    const response = await DELETE(new Request("http://localhost/api/tours", {
      method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, version: 1 }),
    }));
    expect(response.status).toBe(400);
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes by query parameters without a body and rejects invalid or duplicate parameters", async () => {
    const request = (query: string) => DELETE(new Request(`http://localhost/api/tours?${query}`, { method: "DELETE" }));
    remove.mockResolvedValueOnce().mockRejectedValueOnce(new TourConflictError());
    expect(await (await request(`id=${id}&version=1`)).json()).toEqual({ deleted: true });
    expect(remove).toHaveBeenCalledWith(id, 1);
    expect((await request(`id=${id}&version=1`)).status).toBe(409);
    expect((await request(`id=${id}&version=0`)).status).toBe(400);
    expect((await request(`id=${id}&version=1e2`)).status).toBe(400);
    expect((await request(`id=${id}&version=1&version=2`)).status).toBe(400);
    expect((await request(`id=${id}&version=1&extra=x`)).status).toBe(400);
    expect((await request("id=invalid&version=1")).status).toBe(400);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it("deletes through the client and API without a request body", async () => {
    remove.mockResolvedValueOnce();
    const fetcher = jest.spyOn(globalThis, "fetch").mockImplementation((request, options) => {
      if (typeof request !== "string") throw new TypeError("Expected a relative URL.");
      return DELETE(new Request(new URL(request, "http://localhost"), options));
    });
    await expect(deleteTourClient(id, 1)).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledWith(id, 1);
    fetcher.mockRestore();
  });

  it("reports storage failures without disclosing backend details", async () => {
    list.mockRejectedValue(new Error("secret backend detail"));
    save.mockRejectedValue(new RangeError("secret storage detail"));
    const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
    const response = await GET(new Request("http://localhost/api/tours"));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
    const writeResponse = await post(JSON.stringify({ id, version: 1, ...draft }));
    expect(writeResponse.status).toBe(500);
    expect(await writeResponse.text()).not.toContain("secret");
    log.mockRestore();
  });

  it("reports unexpected parser failures as server errors", async () => {
    const request = new Request("http://localhost/api/tours", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
    const parse = jest.spyOn(JSON, "parse").mockImplementationOnce(() => { throw new Error("unexpected"); });
    expect((await POST(request)).status).toBe(500);
    parse.mockRestore();
    log.mockRestore();
  });
});
