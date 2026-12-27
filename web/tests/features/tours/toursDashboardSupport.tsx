import type * as TourHooks from "@/features/tours/hooks";
import { getCities, getNationalCities, getStates, getVenueManifest, getVenues, getVenueWebsites, listTours, saveTour } from "@/features/tours/services";
import type { DateRange } from "react-day-picker";
import { venueManifestFixture } from "./venueFixtures";

jest.mock("@/features/tours/services", () => ({
  listTours: jest.fn(), saveTour: jest.fn(), deleteTour: jest.fn(), getStates: jest.fn(), getCities: jest.fn(), getNationalCities: jest.fn(),
  getVenueManifest: jest.fn(), getVenues: jest.fn(), getVenueWebsites: jest.fn(), getItineraryRouting: jest.fn(),
}));
jest.mock("@/features/tours/components/ItineraryMap", () => ({ ItineraryMap: () => <div>Tour map</div> }));
jest.mock("@/features/tours/hooks", () => {
  const actual = jest.requireActual<typeof TourHooks>("@/features/tours/hooks");
  return { ...actual, useTourMap: jest.fn(() => ({ containerRef: { current: null }, error: undefined })) };
});
jest.mock("react-day-picker", () => ({
  DayPicker: ({ onSelect }: { readonly onSelect: (range: DateRange) => void }) => (
    <>
      <button type="button" onClick={() => { onSelect({ from: new Date(2027, 0, 1), to: undefined }); }}>Choose January 1</button>
      <button type="button" onClick={() => { onSelect({ from: new Date(2027, 0, 1), to: new Date(2027, 0, 5) }); }}>Choose January 1–5</button>
    </>
  ),
}));

export const id = "7032321a-853f-484d-b48c-766c85cb403f";
export const input = {
  name: "Tour", startDate: "2027-01-01", endDate: "2027-01-05",
  desiredEvents: 2, consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 },
};
export const tour = { id, version: 1, updatedAt: "2027-01-01T00:00:00.000Z", input, dates: ["2027-01-02", "2027-01-04"] };
export const texas = { id: "tx", name: "Texas", subtype: "region" as const, region: "US-TX", longitude: -98, latitude: 31, population: null };
export const austin = { id: "austin", name: "Austin", subtype: "locality" as const, region: "US-TX", longitude: -97, latitude: 30, population: null };
export const list = jest.mocked(listTours);
export const save = jest.mocked(saveTour);

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: () => {
    document.querySelector("dialog")?.setAttribute("open", "");
  } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: () => {
    document.querySelector("dialog")?.removeAttribute("open");
  } });
});

beforeEach(() => {
  jest.clearAllMocks();
  list.mockResolvedValue({ tours: [] });
  save.mockResolvedValue(tour);
  jest.mocked(getStates).mockResolvedValue([texas]);
  jest.mocked(getCities).mockResolvedValue([austin]);
  jest.mocked(getNationalCities).mockResolvedValue([austin]);
  jest.mocked(getVenueManifest).mockResolvedValue(venueManifestFixture);
  jest.mocked(getVenues).mockResolvedValue([]);
  jest.mocked(getVenueWebsites).mockResolvedValue({ websites: [], unavailable: 0, timedOut: 0 });
});
