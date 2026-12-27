import { hall, openEvent, renderPlanner, routing, tour } from "./itineraryPlannerSupport";
import { ITINERARY_QUERY_KEY, MAX_TOUR_DAYS } from "@/constants";
import { localDateTimeInput, parseLocalDateTime, proposeItinerary, type ItineraryRouting } from "@/features/tours/business";
import { useItinerary } from "@/features/tours/hooks";
import { getItineraryRouting, saveTour } from "@/features/tours/services";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

it("reports and allows correcting a nonexistent local time after a city change", async () => {
  const west = { ...hall, id: "west", name: "West Hall", cityId: "west-city", city: "West City" };
  const itinerary = {
    events: [{ id: "10000000-0000-4000-8000-000000000001", candidateId: hall.id,
      startsAt: "2027-03-14T09:30:00.000Z", timeZone: "America/Phoenix", durationMinutes: 120, booked: false }],
    legs: [], flightOverheadMinutes: 120,
  };
  jest.mocked(getItineraryRouting)
    .mockResolvedValueOnce({ zones: new Map([[hall.id, "America/Phoenix"]]), roads: new Map() })
    .mockResolvedValueOnce({ zones: new Map([[west.id, "America/Los_Angeles"]]), roads: new Map() });
  renderPlanner({ ...tour, input: { ...tour.input, startDate: "2027-03-14", endDate: "2027-03-15",
    desiredEvents: 1, consecutiveEvents: 1 }, candidates: [hall, west], itinerary }, false);
  const day = await screen.findByRole("group", { name: "March 14, 2027" });
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(within(day).getByRole("button", { name: /Hall/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent.change(within(dialog).getByLabelText("City"), { target: { value: west.cityId } });
  expect(await within(dialog).findByRole("alert")).toHaveTextContent("does not exist");
  expect(screen.getByRole("button", { name: "Save tour plan" })).toBeDisabled();
  fireEvent.blur(within(dialog).getByLabelText("Local start · America/Phoenix"), {
    target: { value: "2027-03-14T03:30" },
  });
  await waitFor(() => { expect(within(dialog).getByLabelText("Local start · America/Los_Angeles")).toHaveValue("2027-03-14T03:30"); });
});

it("reorders events when their date is edited in the dialog", async () => {
  renderPlanner();
  const firstDay = await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(within(firstDay).getByRole("button", { name: /Hall/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent.blur(within(dialog).getByLabelText("Local start · America/Los_Angeles"), {
    target: { value: "2027-01-04T20:00" },
  });
  expect(within(screen.getByRole("group", { name: "January 4, 2027" })).getByRole("button", { name: /Hall/ })).toBeVisible();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].dates).toEqual(["2027-01-02", "2027-01-04"]);
});

it("keeps an uncreated itinerary unchanged and refuses to save without routing", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useItinerary(tour, jest.fn(), jest.fn(), false), { wrapper });
  act(() => { result.current.moveToDate("missing", "2027-01-01"); });
  expect(result.current.error).toBe("The event could not be found.");
  act(() => {
    result.current.updateEvent("missing", { booked: true });
    result.current.addEvent();
    result.current.removeEvent("missing");
    result.current.savePlan();
  });
  expect(result.current.plan).toBeUndefined();
  expect(result.current.error).toBe("Calculate all travel routes before saving.");
  expect(saveTour).not.toHaveBeenCalled();
});

it("preserves event limits", () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const initial = proposeItinerary(tour, [hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const { result } = renderHook(() => useItinerary({ ...tour, itinerary: initial }, jest.fn(), jest.fn(), false), { wrapper });
  act(() => { result.current.moveToDate("missing", "2027-01-02"); });
  expect(result.current.error).toBe("The event could not be found.");
  act(() => { result.current.moveToDate(initial.events[0].id, "2027-01-01"); });
  expect(result.current.plan?.events).toEqual(initial.events);
  act(() => {
    result.current.removeEvent(initial.events[0].id);
  });
  expect(result.current.plan?.events).toEqual(initial.events);
  const maximum = { ...initial, events: Array.from({ length: MAX_TOUR_DAYS },
    () => ({ ...initial.events[0], id: crypto.randomUUID() })) };
  act(() => { result.current.setPlan(maximum); });
  act(() => { result.current.addEvent(); });
  expect(result.current.plan?.events).toEqual(maximum.events);
});

it("proposes editable events and saves manual booking status", async () => {
  const { close } = renderPlanner();
  const dialog = await openEvent("January 1, 2027");
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark as booked" }));
  fireEvent.change(within(dialog).getByLabelText("Show duration (minutes)"), { target: { value: "90" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.events[0]).toMatchObject({
    booked: true, durationMinutes: 90, candidateId: hall.id,
  });
  await waitFor(() => { expect(close).toHaveBeenCalled(); });
});

it("warns before browser navigation only when the itinerary has unsaved changes", async () => {
  const initial = proposeItinerary(tour, [hall, hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const { unmount } = renderPlanner({ ...tour, itinerary: initial }, false);
  await screen.findByRole("group", { name: "January 1, 2027" });
  const unchanged = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unchanged);
  expect(unchanged.defaultPrevented).toBe(false);
  const dialog = await openEvent("January 1, 2027");
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark as booked" }));
  const changed = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(changed);
  expect(changed.defaultPrevented).toBe(true);
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark as booked" }));
  const restored = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(restored);
  expect(restored.defaultPrevented).toBe(false);
  unmount();
  const afterClose = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(afterClose);
  expect(afterClose.defaultPrevented).toBe(false);
});

it("keeps the planner disabled while its initial route proposal is pending", async () => {
  const pending = Promise.withResolvers<ItineraryRouting>();
  jest.mocked(getItineraryRouting).mockReturnValueOnce(pending.promise);
  renderPlanner();
  expect(await screen.findByRole("button", { name: "Calculating..." })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("Building your itinerary and calculating travel");
  expect(screen.getByRole("button", { name: "Back to dashboard" })).toBeDisabled();
  await act(async () => { pending.resolve(routing); await pending.promise; });
  expect(await screen.findByRole("button", { name: "Save tour plan" })).toBeEnabled();
});

it("blocks saving after a route refresh fails and allows retrying", async () => {
  const { client } = renderPlanner();
  expect(await screen.findByRole("button", { name: "Save tour plan" })).toBeEnabled();
  jest.mocked(getItineraryRouting).mockRejectedValueOnce(new Error("Location unavailable"));
  await act(async () => { await client.invalidateQueries({ queryKey: [ITINERARY_QUERY_KEY] }); });
  expect(await screen.findByRole("alert")).toHaveTextContent("Location unavailable");
  expect(screen.getByRole("button", { name: "Save tour plan" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry route calculation" }));
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
});

it("blocks saving event times that cannot accommodate the preceding show", async () => {
  renderPlanner();
  const dialog = await openEvent("January 2, 2027");
  const secondUtc = within(dialog).getByLabelText("UTC start");
  fireEvent.blur(secondUtc, { target: { value: "2027-01-02T04:30" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/dates must be unique|not enough time/i);
  expect(saveTour).not.toHaveBeenCalled();
});

it("allows adding and removing events", async () => {
  renderPlanner();
  await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(screen.getByRole("button", { name: "Add event" }));
  const dialog = await openEvent("January 3, 2027");
  fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
  expect(within(screen.getByRole("group", { name: "January 3, 2027" })).queryByRole("button", { name: /Hall/ })).not.toBeInTheDocument();
});

it.each([
  ["2027-03-13T20:00", "2027-03-14T20:00"],
  ["2027-11-06T20:00", "2027-11-07T20:00"],
])("preserves local time when adding an event across daylight saving: %s", (start, expected) => {
  const initial = proposeItinerary(tour, [hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const event = { ...initial.events[0], startsAt: parseLocalDateTime(start, "America/Los_Angeles") };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useItinerary({ ...tour, itinerary: { ...initial, events: [event] } },
    jest.fn(), jest.fn(), false), { wrapper });
  act(() => { result.current.addEvent(); });
  const added = result.current.plan?.events[1];
  expect(added).toBeDefined();
  if (added === undefined) throw new Error("The new event was not added.");
  expect(localDateTimeInput(added)).toBe(expected);
});
