import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { ItineraryMap } from "@/features/tours/components/ItineraryMap";
import { useItineraryMap } from "@/features/tours/hooks";
import { candidatePairKey, type Itinerary, type ItineraryRouting, type VenueCandidate } from "@/features/tours/business";
import { bounds, maps, markers, setMapFailure } from "../../mocks/maplibre";

const venues: VenueCandidate[] = [
  { id: "hall", name: "Hall", cityId: "a", city: "Seattle, WA", region: "US-WA", longitude: -122, latitude: 47 },
  { id: "club", name: "Club", cityId: "b", city: "Portland, OR", region: "US-OR", longitude: -123, latitude: 45 },
];
const plan: Itinerary = {
  events: [
    { id: "10000000-0000-4000-8000-000000000001", candidateId: "hall", startsAt: "2027-01-02T04:00:00Z",
      timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true },
    { id: "10000000-0000-4000-8000-000000000002", candidateId: "club", startsAt: "2027-01-03T04:00:00Z",
      timeZone: "America/Los_Angeles", durationMinutes: 120, booked: false },
  ],
  legs: [{ fromEventId: "10000000-0000-4000-8000-000000000001", toEventId: "10000000-0000-4000-8000-000000000002",
    roadDurationSeconds: 100, roadDistanceMeters: 200, mode: "road" }],
  flightOverheadMinutes: 120,
};
const routing: ItineraryRouting = {
  zones: new Map(),
  roads: new Map([[candidatePairKey(venues[0], venues[1]), {
    durationSeconds: 100, distanceMeters: 200, legs: [[[-122, 47], [-123, 45]]],
  }]]),
};

beforeEach(() => {
  jest.useFakeTimers();
  maps.length = 0;
  markers.length = 0;
  bounds.length = 0;
  setMapFailure(false);
});
afterEach(() => { jest.useRealTimers(); });

it("does not initialize a map without an attached container", () => {
  const { result } = renderHook(() => useItineraryMap(plan, venues, routing, jest.fn()));
  act(() => { jest.runOnlyPendingTimers(); });
  expect(result.current.error).toBeUndefined();
  expect(maps).toHaveLength(0);
});

it("displays booked and candidate markers and draws selected road and air routes", () => {
  const scroll = jest.fn();
  HTMLElement.prototype.scrollIntoView = scroll;
  const { rerender, unmount } = render(<>
    <div id={`itinerary-event-${plan.events[0].id}`} />
    <ItineraryMap plan={plan} venues={venues} routing={routing} />
  </>);
  act(() => { jest.runOnlyPendingTimers(); maps[0].loadHandler?.(); });
  expect(markers[0].element).toHaveClass("venue-map-marker-booked");
  expect(markers[1].element).toHaveClass("venue-map-marker-candidate");
  if (markers[0].element === undefined) throw new Error("Missing marker");
  fireEvent.click(markers[0].element);
  expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
  expect(maps[0].fitBounds).toHaveBeenCalled();
  expect(JSON.stringify(maps[0].addSource.mock.calls)).toContain(JSON.stringify({
    type: "LineString", coordinates: [[-122, 47], [-123, 45]],
  }));
  rerender(<>
    <div id={`itinerary-event-${plan.events[0].id}`} />
    <ItineraryMap plan={{ ...plan, legs: [{ ...plan.legs[0], mode: "air" }] }} venues={venues} routing={routing} />
  </>);
  expect(markers[0].remove).toHaveBeenCalled();
  expect(maps[0].removeLayer).toHaveBeenCalled();
  expect(JSON.stringify(maps[0].addLayer.mock.calls)).toContain('"line-dasharray"');
  unmount();
  expect(maps[0].remove).toHaveBeenCalled();
});

it("reports initialization and runtime map failures", () => {
  setMapFailure(true);
  const { unmount } = render(<ItineraryMap plan={plan} venues={venues} routing={routing} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(screen.getByRole("alert")).toHaveTextContent("could not be displayed");
  unmount();
  setMapFailure(false);
  render(<ItineraryMap plan={plan} venues={venues} routing={routing} />);
  act(() => { jest.runOnlyPendingTimers(); maps[0].errorHandler?.(); });
  expect(screen.getByRole("alert")).toHaveTextContent("Some map data could not be loaded");
});

it("shows a booked marker for a venue with both booked and candidate events", () => {
  const sameVenuePlan = {
    ...plan, events: [{ ...plan.events[0], booked: false }, { ...plan.events[1], candidateId: venues[0].id, booked: true }],
  };
  render(<ItineraryMap plan={sameVenuePlan} venues={[venues[0], venues[0]]} routing={routing} />);
  act(() => { jest.runOnlyPendingTimers(); maps[0].loadHandler?.(); });
  expect(markers).toHaveLength(1);
  expect(markers[0].element).toHaveAccessibleName("Hall (booked)");
  expect(maps[0].flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [-122, 47] }));
});
