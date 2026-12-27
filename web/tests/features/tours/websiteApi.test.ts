/** @jest-environment node */
import { getVenueWebsites } from "@/features/tours/services";

afterEach(() => { jest.restoreAllMocks(); });

it("requests only the catalog venue identity and validates checked website results", async () => {
  const signal = new AbortController().signal;
  const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    websites: ["https://example.org"], unavailable: 1,
  }, { headers: { "X-RiffRoute-Website-Timeouts": "0" } }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).resolves.toEqual({
    websites: ["https://example.org"], unavailable: 1, timedOut: 0,
  });
  expect(fetcher).toHaveBeenCalledWith("/api/venues/websites?region=US-WA&venueId=venue-one", { signal, cache: "no-store" });
  fetcher.mockResolvedValueOnce(new Response("", { status: 500 }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).rejects.toThrow("Unable to verify");
  fetcher.mockResolvedValueOnce(Response.json({ websites: ["invalid"], unavailable: 0 }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).rejects.toThrow();
  await expect(getVenueWebsites("../private", "venue-one", signal)).rejects.toThrow();
});

it("distinguishes timeouts and rejects invalid timeout counts", async () => {
  const signal = new AbortController().signal;
  const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    websites: [], unavailable: 2,
  }, { headers: { "X-RiffRoute-Website-Timeouts": "1" } }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).resolves.toEqual({
    websites: [], unavailable: 2, timedOut: 1,
  });
  fetcher.mockResolvedValueOnce(Response.json({ websites: [], unavailable: 1 }, {
    headers: { "X-RiffRoute-Website-Timeouts": "2" },
  }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).rejects.toThrow();
  fetcher.mockResolvedValueOnce(Response.json({ websites: [], unavailable: 1 }, {
    headers: { "X-RiffRoute-Website-Timeouts": "invalid" },
  }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).rejects.toThrow();
  fetcher.mockResolvedValueOnce(Response.json({ websites: [], unavailable: 1 }));
  await expect(getVenueWebsites("US-WA", "venue-one", signal)).rejects.toThrow("missing its timeout count");
});
