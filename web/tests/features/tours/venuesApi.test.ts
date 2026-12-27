/** @jest-environment node */
import { getVenueManifest, getVenues } from "@/features/tours/services";
import { VENUE_RELEASE } from "@/features/tours/business";
import { venueFixture as venue, venueManifestFixture as manifest } from "./venueFixtures";

const signal = new AbortController().signal;
afterEach(() => { jest.restoreAllMocks(); });

it("validates the manifest and sequentially loads only the selected states", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-CA", venues: [] }))
    .mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-TX", venues: [venue] }));
  await expect(getVenueManifest(signal)).resolves.toEqual(manifest);
  await expect(getVenues(["US-TX", "US-CA", "US-TX"], manifest, signal)).resolves.toEqual([venue]);
  expect(fetcher.mock.calls.slice(1).map(([url]) => url)).toEqual([
    `/overture/venues/${VENUE_RELEASE}/US-CA.json`, `/overture/venues/${VENUE_RELEASE}/US-TX.json`,
  ]);
  expect(fetcher.mock.calls[2][1]?.signal).toBe(signal);
});

it("does not return partial results when one state's catalog fails", async () => {
  jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-CA", venues: [] }))
    .mockResolvedValueOnce(new Response("", { status: 503 }));
  await expect(getVenues(["US-TX", "US-CA"], manifest, signal)).rejects.toThrow("Unable to load venues");
});

it("rejects missing, malformed, duplicate, cross-state and truncated catalog data", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch");
  fetcher.mockResolvedValueOnce(new Response("", { status: 404 }));
  await expect(getVenueManifest(signal)).rejects.toThrow("Unable to load");
  fetcher.mockResolvedValueOnce(Response.json({ ...manifest, release: "bad" }));
  await expect(getVenueManifest(signal)).rejects.toThrow();
  fetcher.mockResolvedValueOnce(Response.json({ ...manifest, regions: manifest.regions.map(() => ({ region: "US-TX", count: 1 })) }));
  await expect(getVenueManifest(signal)).rejects.toThrow("inconsistent state coverage");
  await expect(getVenues(["../bad"], manifest, signal)).rejects.toThrow();
  await expect(getVenues(["US-ZZ"], manifest, signal)).rejects.toThrow("No venue catalog");
  for (const changes of [
    { region: "US-CA" }, { venues: [] }, { venues: [venue, venue] },
    { venues: [{ ...venue, addresses: [] }] },
    { venues: [{ ...venue, addresses: [{ ...venue.addresses[0], country: "CA" }] }] },
    { venues: [{ ...venue, addresses: [{ ...venue.addresses[0], region: "US-CA" }] }] },
  ]) {
    fetcher.mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-TX", venues: [venue], ...changes }));
    await expect(getVenues(["US-TX"], manifest, signal)).rejects.toThrow("inconsistent");
  }
  fetcher.mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-TX", venues: [{ ...venue, latitude: 99 }] }));
  await expect(getVenues(["US-TX"], manifest, signal)).rejects.toThrow();
});

it("merges multiple state addresses for the same venue instead of losing a city match", async () => {
  const california = { ...venue, addresses: [{ ...venue.addresses[0], region: "US-CA" }] };
  jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-CA", venues: [california] }))
    .mockResolvedValueOnce(Response.json({ release: VENUE_RELEASE, region: "US-TX", venues: [venue] }));
  const counts = { ...manifest, regions: manifest.regions.map((entry) => entry.region === "US-CA" ? { ...entry, count: 1 } : entry) };
  const result = await getVenues(["US-CA", "US-TX"], counts, signal);
  expect(result).toHaveLength(1);
  expect(result[0].addresses.map((address) => address.region)).toEqual(["US-CA", "US-TX"]);
});

it("propagates cancellation without continuing to download other state files", async () => {
  const controller = new AbortController();
  const fetcher = jest.spyOn(globalThis, "fetch").mockImplementationOnce((input, init) => {
    expect(input).toContain("US-CA.json");
    expect(init?.signal).toBe(controller.signal);
    controller.abort();
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  });
  await expect(getVenues(["US-CA", "US-TX"], manifest, controller.signal)).rejects.toThrow("Aborted");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
