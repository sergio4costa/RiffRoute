import { act, render, renderHook, screen } from "@testing-library/react";
import { TourMap } from "@/features/tours/components/TourMap";
import { useTourMap } from "@/features/tours/hooks";
import { MAP_WORKER_PATH } from "@/constants";
import { bounds, maps, markers, setMapFailure, setWorkerUrl } from "../../mocks/maplibre";
import { venueFixture } from "./venueFixtures";
import { fireEvent } from "@testing-library/react";

const texas = { id: "tx", name: "Texas", subtype: "region" as const, region: "US-TX", longitude: -98, latitude: 31, population: null };
const city = { id: "one", label: "Austin, TX", region: "US-TX", longitude: -97, latitude: 30 };
const onSelectVenue = jest.fn();
const scrollIntoView = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  scrollIntoView.mockClear();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  maps.length = 0;
  markers.length = 0;
  bounds.length = 0;
  setMapFailure(false);
});
afterEach(() => { jest.useRealTimers(); });

it("updates the map as states and cities change and cleans up markers", () => {
  const { rerender, unmount } = render(<TourMap state={undefined} locations={[]} cityCount={0} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(setWorkerUrl).toHaveBeenCalledWith(MAP_WORKER_PATH);
  expect(maps[0].flyTo).toHaveBeenCalled();
  rerender(<TourMap state={texas} locations={[]} cityCount={0} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(markers).toHaveLength(0);
  rerender(<TourMap state={texas} locations={[city]} cityCount={1} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(maps[0].fitBounds).toHaveBeenCalled();
  rerender(<TourMap state={undefined} locations={[city]} cityCount={1} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(markers[0].remove).toHaveBeenCalled();
  expect(maps[0].flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [-97, 30], zoom: 8 }));
  rerender(<TourMap state={undefined} locations={[city]} cityCount={2} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(screen.getByText("2 cities selected")).toBeVisible();
  unmount();
  expect(maps[0].remove).toHaveBeenCalled();
});

it("does not construct a map without a mounted container", () => {
  renderHook(() => useTourMap(undefined, [], undefined, [], [], onSelectVenue));
  act(() => { jest.runOnlyPendingTimers(); });
  expect(maps).toHaveLength(0);
});

it("centers the selected venue and restores the area when selection is cleared", () => {
  const venue = { ...city, id: "venue", label: "Music Hall", longitude: -95, latitude: 29 };
  const { rerender } = render(<TourMap state={texas} locations={[city]} cityCount={1} focusedVenue={venue} venues={[venueFixture]} candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(maps[0].flyTo).toHaveBeenLastCalledWith({ center: [-95, 29], zoom: 14 });
  expect(screen.getByText("Showing venue: Music Hall")).toBeVisible();
  expect(markers).toHaveLength(2);
  rerender(<TourMap state={texas} locations={[city]} cityCount={1} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(markers[0].remove).toHaveBeenCalled();
  expect(maps[0].fitBounds).toHaveBeenCalled();
});
it("reports map data errors", () => {
  render(<TourMap state={undefined} locations={[]} cityCount={0} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  act(() => { maps[0].errorHandler?.(); });
  expect(screen.getByRole("alert")).toHaveTextContent("Some map data could not be loaded");
});

it("reports a map initialization failure", () => {
  setMapFailure(true);
  render(<TourMap state={undefined} locations={[]} cityCount={0} venues={[]} candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(screen.getByRole("alert")).toHaveTextContent("browser graphics support");
});

it("plots venues, selects markers, highlights selection and resizes for panel changes", () => {
  const select = jest.fn();
  const { rerender, unmount } = render(<TourMap state={undefined} locations={[city]} cityCount={1}
    venues={[venueFixture]} candidates={[]} onSelectVenue={select} activeCities={[city]} panel="map" />);
  act(() => { jest.runOnlyPendingTimers(); });
  const marker = markers.find((marker) => marker.element !== undefined);
  if (marker?.element === undefined) throw new Error("Missing venue marker");
  expect(marker.element).toHaveAccessibleName(`View ${venueFixture.name}`);
  fireEvent.click(marker.element);
  expect(select).toHaveBeenCalledWith(venueFixture);
  expect(screen.getByText(/1 venue markers/)).toBeVisible();
  expect(screen.getByText("Austin, TX · Venues")).toBeVisible();
  rerender(<TourMap state={undefined} locations={[city]} cityCount={1} venues={[venueFixture]} candidates={[]}
    focusedVenue={{ ...city, id: venueFixture.id, label: venueFixture.name }} onSelectVenue={select} panel="venues" />);
  expect(marker.remove).toHaveBeenCalled();
  expect(markers).toHaveLength(4);
  const selectedMarker = markers.at(-1);
  if (selectedMarker?.element === undefined) throw new Error("Missing selected marker");
  expect(selectedMarker.element).toHaveClass("venue-map-marker-selected");
  fireEvent.click(selectedMarker.element);
  expect(select).toHaveBeenCalledTimes(2);
  expect(maps[0].resize).toHaveBeenCalled();
  unmount();
  expect(selectedMarker.remove).toHaveBeenCalled();
});

it("fits all venue results across selected cities and marks candidates without reframing", () => {
  const second = { ...venueFixture, id: "two", name: "Other Hall", longitude: -97, latitude: 30 };
  const candidate = {
    id: second.id, name: second.name, cityId: city.id, city: city.label, region: city.region,
    longitude: second.longitude, latitude: second.latitude,
  };
  const venues = [venueFixture, second];
  const locations = [city, { ...city, id: "houston", longitude: -95.3, latitude: 29.8 }];
  const { rerender } = render(<TourMap state={undefined} locations={locations} cityCount={2}
    venues={venues} candidates={[]} onSelectVenue={onSelectVenue} activeCities={locations} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(bounds[0].extend.mock.calls).toEqual([
    [[venueFixture.longitude, venueFixture.latitude]], [[second.longitude, second.latitude]],
  ]);
  expect(maps[0].fitBounds).toHaveBeenLastCalledWith(bounds[0], { padding: 60, maxZoom: 14 });
  expect(screen.getByText("2 cities · Venues")).toBeVisible();
  rerender(<TourMap state={undefined} locations={locations} cityCount={2} venues={venues}
    candidates={[candidate]} onSelectVenue={onSelectVenue} activeCities={locations} />);
  const marker = markers.at(-1);
  expect(marker?.element).toHaveClass("venue-map-marker-candidate");
  expect(marker?.element).toHaveAccessibleName("View Other Hall (selected candidate)");
  expect(screen.getByText("C = selected candidate")).toBeVisible();
  expect(maps[0].fitBounds).toHaveBeenCalledTimes(1);
  rerender(<TourMap state={undefined} locations={locations} cityCount={2} venues={venues}
    candidates={[candidate]} onSelectVenue={onSelectVenue} activeCities={locations}
    focusedVenue={{ ...city, id: second.id, label: second.name }} panel="map" />);
  expect(markers.at(-1)?.element).toHaveClass("venue-map-marker-candidate", "venue-map-marker-selected");
  expect(maps[0].fitBounds).toHaveBeenCalledTimes(1);
  expect(maps[0].flyTo).toHaveBeenLastCalledWith({ center: [second.longitude, second.latitude], zoom: 14 });
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  rerender(<TourMap state={undefined} locations={locations} cityCount={2} venues={venues}
    candidates={[candidate]} onSelectVenue={onSelectVenue} activeCities={locations} />);
  expect(maps[0].fitBounds).toHaveBeenCalledTimes(2);
});

it("caps the zoom when multiple venues have identical coordinates", () => {
  const second = { ...venueFixture, id: "two" };
  render(<TourMap state={undefined} locations={[city]} cityCount={1} venues={[venueFixture, second]}
    candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(bounds[0].extend).toHaveBeenCalledTimes(2);
  expect(maps[0].fitBounds).toHaveBeenCalledWith(bounds[0], { padding: 60, maxZoom: 14 });
});

it("distinguishes a booked venue from an ordinary selected candidate", () => {
  const second = { ...venueFixture, id: "two", name: "Other Hall", longitude: -97, latitude: 30 };
  const candidates = [venueFixture, second].map((venue) => ({
    id: venue.id, name: venue.name, cityId: city.id, city: city.label, region: city.region,
    longitude: venue.longitude, latitude: venue.latitude,
  }));
  render(<TourMap state={undefined} locations={[city]} cityCount={1} venues={[venueFixture, second]}
    candidates={candidates} bookedVenueIds={[venueFixture.id]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  const venueMarkers = markers.filter((marker) => marker.element !== undefined);
  expect(venueMarkers[0].element).toHaveClass("venue-map-marker-booked");
  expect(venueMarkers[1].element).toHaveClass("venue-map-marker-candidate");
  expect(venueMarkers[0].element).toHaveAccessibleName(`View ${venueFixture.name} (booked)`);
});

it("recenters when the same venue is selected again without reframing on unrelated updates", () => {
  const focus = { ...city, id: venueFixture.id, label: venueFixture.name };
  const venues = [venueFixture];
  const locations = [city];
  const { rerender } = render(<TourMap state={undefined} locations={locations} cityCount={1} venues={venues}
    focusedVenue={focus} candidates={[]} onSelectVenue={onSelectVenue} />);
  act(() => { jest.runOnlyPendingTimers(); });
  expect(maps[0].flyTo).toHaveBeenCalledTimes(1);
  rerender(<TourMap state={undefined} locations={locations} cityCount={1} venues={venues}
    focusedVenue={focus} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(maps[0].flyTo).toHaveBeenCalledTimes(1);
  rerender(<TourMap state={undefined} locations={locations} cityCount={1} venues={venues}
    focusedVenue={{ ...focus }} candidates={[]} onSelectVenue={onSelectVenue} />);
  expect(maps[0].flyTo).toHaveBeenCalledTimes(2);
});
