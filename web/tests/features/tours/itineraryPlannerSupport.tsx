import { candidatePairKey, type ItineraryRouting, type TourRecord } from "@/features/tours/business";
import { ItineraryPlanner } from "@/features/tours/components/ItineraryPlanner";
import { getItineraryRouting, saveTour } from "@/features/tours/services";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("@/features/tours/services", () => ({ getItineraryRouting: jest.fn(), saveTour: jest.fn() }));
jest.mock("@/features/tours/components/ItineraryMap", () => ({ ItineraryMap: () => <div>Tour map</div> }));

export const city = { id: "seattle", label: "Seattle, WA", region: "US-WA", longitude: -122.3, latitude: 47.6 };
export const hall = { id: "hall", name: "Hall", cityId: city.id, city: city.label, region: city.region,
  longitude: city.longitude, latitude: city.latitude };
export const tour: TourRecord = {
  id: "10000000-0000-4000-8000-000000000001", version: 1, updatedAt: "2027-01-01T00:00:00.000Z",
  input: { name: "Tour", startDate: "2027-01-01", endDate: "2027-01-10", desiredEvents: 2,
    consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 },
    area: { type: "cities", cities: [city.label], locations: [city] } },
  dates: [], candidates: [hall],
};
export const routing: ItineraryRouting = {
  zones: new Map([[hall.id, "America/Los_Angeles"]]),
  roads: new Map([[candidatePairKey(hall, hall), { distanceMeters: 0, durationSeconds: 0,
    legs: [[[-122.3, 47.6], [-122.3, 47.6]]] }]]),
};

export const renderPlanner = (selectedTour: TourRecord = tour, autoPropose = true) => {
  const close = jest.fn();
  const editCandidates = jest.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { unmount } = render(<QueryClientProvider client={client}>
    <ItineraryPlanner tour={selectedTour} onClose={close} onEditCandidates={editCandidates} onBusyChange={jest.fn()} autoPropose={autoPropose} />
  </QueryClientProvider>);
  return { close, client, editCandidates, unmount };
};

export const openEvent = async (date: string) => {
  const day = await screen.findByRole("group", { name: date });
  fireEvent.click(within(day).getByRole("button", { name: /Hall/ }));
  return screen.getByRole("dialog", { name: "Edit event" });
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getItineraryRouting).mockResolvedValue(routing);
  jest.mocked(saveTour).mockImplementation((id, version, draft) => Promise.resolve({
    ...draft, id, version: version + 1, updatedAt: tour.updatedAt,
  }));
});

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: () => {
    document.querySelector("dialog")?.setAttribute("open", "");
  } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: () => {
    document.querySelector("dialog")?.removeAttribute("open");
  } });
});
