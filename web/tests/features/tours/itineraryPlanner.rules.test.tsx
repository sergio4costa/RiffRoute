import { hall, openEvent, renderPlanner, routing, tour } from "./itineraryPlannerSupport";
import { parseLocalDateTime, proposeItinerary } from "@/features/tours/business";
import { ItineraryEventCard } from "@/features/tours/components/ItineraryEventCard";
import { useItinerary } from "@/features/tours/hooks";
import { saveTour } from "@/features/tours/services";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";

it("reports an unavailable local time instead of silently shifting a new event", () => {
  const initial = proposeItinerary(tour, [hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const event = { ...initial.events[0], startsAt: parseLocalDateTime("2027-03-13T02:30", "America/Los_Angeles") };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useItinerary({ ...tour, itinerary: { ...initial, events: [event] } },
    jest.fn(), jest.fn(), false), { wrapper });
  act(() => { result.current.addEvent(); });
  expect(result.current.plan?.events).toHaveLength(1);
  expect(result.current.error).toContain("does not exist");
});

it("prevents removing the only event in a tour", async () => {
  renderPlanner({ ...tour, input: { ...tour.input, desiredEvents: 1, consecutiveEvents: 1 } });
  const event = await openEvent("January 1, 2027");
  expect(within(event).getByRole("button", { name: "Remove" })).toBeDisabled();
});

it("preserves a booked event when the user declines changing or removing it", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  renderPlanner();
  const first = await openEvent("January 1, 2027");
  fireEvent.click(within(first).getByRole("checkbox", { name: "Mark as booked" }));
  const utc = within(first).getByLabelText("UTC start");
  fireEvent.change(utc, { target: { value: "2027-01-03T04:00" } });
  fireEvent.blur(utc);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(utc).toHaveValue("2027-01-02T04:00");
  fireEvent.click(within(first).getByRole("button", { name: "Remove" }));
  expect(within(screen.getByRole("group", { name: "January 2, 2027" })).getByRole("button", { name: /Hall/ })).toBeVisible();
  expect(within(first).getByRole("checkbox", { name: "Mark as booked" })).toBeChecked();
  expect(confirm).toHaveBeenCalledTimes(2);
  confirm.mockRestore();
});

it("confirms local time changes to booked events and restores a declined edit", () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const update = jest.fn();
  const event = { id: "10000000-0000-4000-8000-000000000001", candidateId: hall.id,
    startsAt: "2027-01-02T04:00:00.000Z", timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true };
  render(<ItineraryEventCard event={event} index={0} total={2} candidates={[hall]} loading={false}
    onUpdate={update} onRemove={jest.fn()} onError={jest.fn()} />);
  const local = screen.getByLabelText("Local start · America/Los_Angeles");
  fireEvent.change(local, { target: { value: "2027-01-01T18:30" } });
  fireEvent.blur(local);
  expect(local).toHaveValue("2027-01-01T20:00");
  expect(update).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.change(local, { target: { value: "2027-01-01T18:30" } });
  fireEvent.blur(local);
  expect(update).toHaveBeenCalledWith({ startsAt: "2027-01-02T02:30:00.000Z" });
  confirm.mockRestore();
});

it("does not ask for confirmation or update a booked event when its time is unchanged", () => {
  const confirm = jest.spyOn(window, "confirm");
  const update = jest.fn();
  const event = { id: "10000000-0000-4000-8000-000000000001", candidateId: hall.id,
    startsAt: "2027-01-02T04:00:00.000Z", timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true };
  render(<ItineraryEventCard event={event} index={0} total={1} candidates={[hall]} loading={false}
    onUpdate={update} onRemove={jest.fn()} onError={jest.fn()} />);
  fireEvent.blur(screen.getByLabelText("Local start · America/Los_Angeles"));
  fireEvent.blur(screen.getByLabelText("UTC start"));
  expect(confirm).not.toHaveBeenCalled();
  expect(update).not.toHaveBeenCalled();
  confirm.mockRestore();
});

it("asks before reducing the consecutive-event limit when events are removed", async () => {
  const itinerary = proposeItinerary(tour, [hall, hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  renderPlanner({ ...tour, input: { ...tour.input, desiredEvents: 3, consecutiveEvents: 3 }, itinerary }, false);
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  expect(saveTour).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent("Confirm the proposed tour settings");
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].input.consecutiveEvents).toBe(2);
  confirm.mockRestore();
});

it("retains confirmed settings after a failed save", async () => {
  const itinerary = proposeItinerary(tour, [hall, hall], routing.zones, routing.roads, () => crypto.randomUUID());
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  jest.mocked(saveTour).mockRejectedValueOnce(new Error("Save failed"));
  renderPlanner({ ...tour, input: { ...tour.input, desiredEvents: 3, consecutiveEvents: 3 }, itinerary }, false);
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(2); });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(jest.mocked(saveTour).mock.calls[1][2].input.consecutiveEvents).toBe(2);
  confirm.mockRestore();
});

it("rejects an empty UTC time without changing the existing event", () => {
  const update = jest.fn();
  const error = jest.fn();
  const event = { id: "10000000-0000-4000-8000-000000000001", candidateId: hall.id,
    startsAt: "2027-01-02T04:00:00.000Z", timeZone: "America/Los_Angeles", durationMinutes: 120, booked: false };
  render(<ItineraryEventCard event={event} index={0} total={1} candidates={[hall]} loading={false}
    onUpdate={update} onRemove={jest.fn()} onError={error} />);
  const utc = screen.getByLabelText("UTC start");
  fireEvent.change(utc, { target: { value: "" } });
  fireEvent.blur(utc);
  expect(utc).toHaveValue("2027-01-02T04:00");
  expect(error).toHaveBeenCalledWith("Invalid UTC event time.");
  expect(update).not.toHaveBeenCalled();
});

it("applies a manual local time adjustment and allows changing travel mode", async () => {
  renderPlanner();
  const first = await openEvent("January 1, 2027");
  fireEvent.change(screen.getByLabelText("Additional air travel time (minutes)"), { target: { value: "180" } });
  fireEvent.blur(within(first).getByLabelText("Local start · America/Los_Angeles"), {
    target: { value: "2027-01-01T18:30" },
  });
  expect(within(first).getByLabelText("UTC start")).toHaveValue("2027-01-02T02:30");
  fireEvent.click(within(first).getByRole("button", { name: "Close" }));
  const second = await openEvent("January 2, 2027");
  fireEvent.change(within(second).getByLabelText("Travel method · Recommended: road"), { target: { value: "air" } });
  fireEvent.click(within(second).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.legs[0].mode).toBe("air");
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.flightOverheadMinutes).toBe(180);
});

it("keeps travel mode changes independent across a multi-leg itinerary", async () => {
  renderPlanner();
  await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(screen.getByRole("button", { name: "Add event" }));
  let dialog = await openEvent("January 3, 2027");
  fireEvent.blur(within(dialog).getByLabelText("UTC start"), { target: { value: "2027-01-05T04:00" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  dialog = await openEvent("January 2, 2027");
  fireEvent.change(within(dialog).getByLabelText("Travel method · Recommended: road"), { target: { value: "air" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  dialog = await openEvent("January 4, 2027");
  fireEvent.change(within(dialog).getByLabelText("Travel method · Recommended: road"), { target: { value: "air" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  dialog = await openEvent("January 2, 2027");
  fireEvent.change(within(dialog).getByLabelText("Travel method · Recommended: road"), { target: { value: "road" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.legs.map((leg) => leg.mode)).toEqual(["road", "air"]);
});
