import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { useGeography } from "@/features/tours/hooks";
import { getCities, getNationalCities, getStates } from "@/features/tours/services";

jest.mock("@/features/tours/services", () => ({ getCities: jest.fn(), getNationalCities: jest.fn(), getStates: jest.fn() }));

const texas = { id: "tx", name: "Texas", subtype: "region" as const, region: "US-TX", longitude: -98, latitude: 31, population: null };
const city = { id: "one", name: "Austin", subtype: "locality" as const, region: "US-TX", longitude: -97, latitude: 30, population: null };
const Wrapper = ({ children }: { readonly children: ReactNode }) => {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

beforeEach(() => {
  jest.mocked(getStates).mockResolvedValue([texas]);
  jest.mocked(getCities).mockResolvedValue([city]);
  jest.mocked(getNationalCities).mockResolvedValue([]);
});

it("loads and filters cities only after selecting a state", async () => {
  const { result } = renderHook(() => useGeography(undefined), { wrapper: Wrapper });
  await waitFor(() => { expect(result.current.states).toEqual([texas]); });
  expect(getCities).not.toHaveBeenCalled();
  act(() => { result.current.chooseState("US-TX"); result.current.setSearch("aus"); });
  await waitFor(() => { expect(result.current.matches).toEqual([city]); });
  act(() => { result.current.selectCity(city); });
  await waitFor(() => { expect(result.current.area).toMatchObject({ type: "cities", cities: ["Austin, TX"] }); });
  expect(result.current.locations[0].id).toBe("one");
});

it("refreshes the visible state catalog after its cache interval", async () => {
  jest.useFakeTimers();
  try {
    jest.mocked(getStates).mockClear();
    const { unmount } = renderHook(() => useGeography(undefined), { wrapper: Wrapper });
    await act(async () => { await Promise.resolve(); });
    expect(getStates).toHaveBeenCalledTimes(1);
    await act(async () => { await jest.advanceTimersByTimeAsync(60_000); });
    expect(getStates).toHaveBeenCalledTimes(2);
    unmount();
  } finally {
    jest.useRealTimers();
  }
});

it("removes the correct city when labels are duplicated", () => {
  const first = { id: "one", label: "Austin, TX", region: "US-TX", longitude: -97, latitude: 30 };
  const second = { ...first, id: "two" };
  const area = { type: "cities" as const, cities: [first.label, second.label], locations: [first, second] };
  const { result } = renderHook(() => useGeography(area), { wrapper: Wrapper });
  act(() => { result.current.removeCity(1); });
  expect(result.current.cityNames).toEqual(["Austin, TX"]);
  expect(result.current.locations).toEqual([first]);
});

it("prevents more than 100 selected cities without dropping the existing selection", async () => {
  const locations = [...Array<undefined>(100).keys()].map((index) => ({
    id: String(index), label: `City ${index}`, region: "US-TX", longitude: -97, latitude: 30,
  }));
  const area = { type: "cities" as const, cities: locations.map((location) => location.label), locations };
  const { result } = renderHook(() => useGeography(area), { wrapper: Wrapper });
  act(() => { result.current.selectCity(city); });
  await waitFor(() => { expect(result.current.selectionError).toContain("100"); });
  expect(result.current.cityNames).toHaveLength(100);
});

it("does not remove a city while a candidate belongs to it", () => {
  const location = { id: "one", label: "Austin, TX", region: "US-TX", longitude: -97, latitude: 30 };
  const candidate = { id: "venue", name: "Hall", cityId: "one", city: location.label, region: "US-TX", longitude: -97, latitude: 30 };
  const { result } = renderHook(() => useGeography({ type: "cities", cities: [location.label], locations: [location] }, [candidate]), { wrapper: Wrapper });
  act(() => { result.current.removeCity(0); });
  expect(result.current.cityNames).toEqual([location.label]);
  expect(result.current.selectionError).toContain("Remove this city's venue candidates");
});

it("preserves an unknown saved state while its catalog entry is unavailable", () => {
  const area = { type: "state" as const, country: "United States" as const, state: "Unknown" };
  const { result } = renderHook(() => useGeography(area), { wrapper: Wrapper });
  act(() => { result.current.chooseState("Unknown"); });
  expect(result.current.area).toEqual(area);
});

it("searches nationwide and preserves cities selected across states", async () => {
  const other = { ...city, id: "two", name: "Austin", region: "US-MN", longitude: -92, latitude: 43 };
  jest.mocked(getNationalCities).mockResolvedValue([city, other]);
  jest.mocked(getCities).mockImplementation((region) => Promise.resolve(region === "US-TX" ? [city] : [other]));
  const { result } = renderHook(() => useGeography(undefined), { wrapper: Wrapper });
  expect(getNationalCities).not.toHaveBeenCalled();
  act(() => { result.current.setSearch("aus"); });
  await waitFor(() => { expect(result.current.matches).toEqual([city, other]); });
  act(() => { result.current.selectCity(result.current.matches[0]); });
  await waitFor(() => { expect(result.current.cityNames).toEqual(["Austin, TX"]); });
  act(() => { result.current.setSearch("aus"); });
  act(() => { result.current.selectCity(result.current.matches[1]); });
  await waitFor(() => { expect(result.current.cityNames).toEqual(["Austin, TX", "Austin, MN"]); });
  expect(result.current.locations.map((location) => location.id)).toEqual(["one", "two"]);
  act(() => { result.current.chooseState("US-TX"); });
  expect(result.current.area).toMatchObject({ type: "cities", cities: ["Austin, TX", "Austin, MN"] });
  act(() => { result.current.chooseState(""); result.current.setSearch("aus"); });
  expect(result.current.matches).toEqual([city, other]);
});

it("reports a missing city in the state catalog without changing the selection", async () => {
  jest.mocked(getNationalCities).mockResolvedValue([city]);
  jest.mocked(getCities).mockResolvedValue([]);
  const { result } = renderHook(() => useGeography(undefined), { wrapper: Wrapper });
  act(() => { result.current.setSearch("aus"); });
  await waitFor(() => { expect(result.current.matches).toEqual([city]); });
  act(() => { result.current.selectCity(city); });
  await waitFor(() => { expect(result.current.selectionError).toContain("Could not load"); });
  expect(result.current.cityNames).toEqual([]);
});

it("limits nationwide suggestions without loading individual states", async () => {
  jest.mocked(getCities).mockClear();
  jest.mocked(getNationalCities).mockResolvedValue(
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => ({ ...city, id: String(index) })),
  );
  const { result } = renderHook(() => useGeography(undefined), { wrapper: Wrapper });
  act(() => { result.current.setSearch("aus"); });
  await waitFor(() => { expect(result.current.matches).toHaveLength(8); });
  expect(getCities).not.toHaveBeenCalled();
});
