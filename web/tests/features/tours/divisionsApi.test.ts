/** @jest-environment node */
import { getCities, getNationalCities, getStates } from "@/features/tours/services";

const division = { id: "tx", name: "Texas", subtype: "region", region: "US-TX", longitude: -98, latitude: 31, population: null };

afterEach(() => { jest.restoreAllMocks(); });

it("loads and validates the Overture catalog for a state", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ release: "2026-12-16.0", states: [division] }))
    .mockResolvedValueOnce(Response.json({ release: "2026-12-16.0", cities: [division] }));
  expect(await getStates()).toEqual([division]);
  expect(await getCities("US-TX")).toEqual([division]);
  expect(fetcher).toHaveBeenLastCalledWith("/overture/US-TX.json");
});

it("rejects failed responses, invalid catalog data, and invalid region paths", async () => {
  jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("", { status: 500 }))
    .mockResolvedValueOnce(new Response("", { status: 500 }))
    .mockResolvedValueOnce(Response.json({ release: "bad", states: [] }));
  await expect(getStates()).rejects.toThrow("Unable to load states.");
  await expect(getCities("US-TX")).rejects.toThrow("Unable to load cities");
  await expect(getStates()).rejects.toThrow();
  await expect(getCities("../bad")).rejects.toThrow();
});

it("loads and validates the nationwide city index", async () => {
  const fetcher = jest.spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({ release: "2026-12-16.0", cities: [["one", "Austin", "US-TX"]] }))
    .mockResolvedValueOnce(new Response("", { status: 500 }))
    .mockResolvedValueOnce(Response.json({ release: "2026-12-16.0", cities: [["one", "Austin", "../bad"]] }));
  await expect(getNationalCities()).resolves.toEqual([{ id: "one", name: "Austin", region: "US-TX" }]);
  expect(fetcher).toHaveBeenCalledWith("/overture/cities-index.json");
  await expect(getNationalCities()).rejects.toThrow("Unable to load the national city catalog.");
  await expect(getNationalCities()).rejects.toThrow();
});
