/** @jest-environment node */
import { candidatePairKey, type VenueCandidate } from "@/features/tours/business";
import { getItineraryRouting } from "@/features/tours/services/itineraryRouting";
import { getItineraryRoads, getItineraryZones } from "@/features/tours/services/itineraryApi";

jest.mock("@/features/tours/services/itineraryApi", () => ({
  getItineraryRoads: jest.fn(), getItineraryZones: jest.fn(),
}));

const venues: VenueCandidate[] = [...Array<undefined>(7).keys()].map((index) => ({
  id: `venue-${index}`, name: `Venue ${index}`, cityId: "city", city: "City, WA",
  region: "US-WA", longitude: -122 + index, latitude: 47,
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getItineraryZones).mockImplementation((items) => Promise.resolve({
    items: items.map(({ id }) => ({ id, timeZone: "America/Los_Angeles" })),
  }));
  jest.mocked(getItineraryRoads).mockImplementation((items) => Promise.resolve({
    items: items.map(({ id, origin, destination }) => ({
      id, road: { distanceMeters: 100, durationSeconds: 30, legs: [[origin, destination]] },
    })),
  }));
});

it("batches unique venues and routes, and calculates zero-distance connections locally", async () => {
  const signal = new AbortController().signal;
  const result = await getItineraryRouting([venues[0], venues[0], ...venues.slice(1), venues[0], venues[1]], signal);
  expect(getItineraryZones).toHaveBeenCalledTimes(2);
  expect(getItineraryRoads).toHaveBeenCalledTimes(2);
  expect(jest.mocked(getItineraryZones).mock.calls.every(([batch, passed]) => batch.length <= 5 && passed === signal)).toBe(true);
  expect(jest.mocked(getItineraryRoads).mock.calls.every(([batch, passed]) => batch.length <= 5 && passed === signal)).toBe(true);
  expect(result.zones.size).toBe(7);
  expect(result.roads.get(candidatePairKey(venues[0], venues[0]))?.durationSeconds).toBe(0);
  expect(result.roads.get(candidatePairKey(venues[0], venues[1]))?.durationSeconds).toBe(30);
});

it("fails explicitly if the provider omits a requested time zone or road", async () => {
  jest.mocked(getItineraryZones).mockResolvedValueOnce({ items: [] });
  await expect(getItineraryRouting([venues[0]])).rejects.toThrow("time zone");
  jest.mocked(getItineraryRoads).mockResolvedValueOnce({ items: [] });
  await expect(getItineraryRouting(venues.slice(0, 2))).rejects.toThrow("road route");
});
