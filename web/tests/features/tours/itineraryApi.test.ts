/** @jest-environment node */
import { getItineraryRoads, getItineraryZones } from "@/features/tours/services/itineraryApi";

afterEach(() => { jest.restoreAllMocks(); });

it("sends itinerary batches with cancellation and validates provider responses", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ items: [{ id: "1", timeZone: "America/Los_Angeles" }] }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: "2", road: null }] }));
  const signal = new AbortController().signal;
  await expect(getItineraryZones([{ id: "1", position: [-122, 47] }], signal))
    .resolves.toEqual({ items: [{ id: "1", timeZone: "America/Los_Angeles" }] });
  await expect(getItineraryRoads([{ id: "2", origin: [-122, 47], destination: [-123, 46] }], signal))
    .resolves.toEqual({ items: [{ id: "2", road: null }] });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0][1]?.signal).toBe(signal);
});

it("rejects malformed batches and provider errors without inventing route data", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ items: [{ id: "1", road: { durationSeconds: -1 } }] }))
    .mockResolvedValueOnce(Response.json({ error: "Location unavailable" }, { status: 502 }));
  await expect(getItineraryZones([{ id: "1", position: [181, 47] }])).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  await expect(getItineraryRoads([{ id: "1", origin: [-122, 47], destination: [-123, 46] }])).rejects.toThrow();
  await expect(getItineraryZones([{ id: "1", position: [-122, 47] }])).rejects.toThrow("Location unavailable");
});
