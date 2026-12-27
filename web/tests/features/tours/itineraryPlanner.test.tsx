import { hall, renderPlanner, routing, tour } from "./itineraryPlannerSupport";
import { candidatePairKey, type ItineraryRouting } from "@/features/tours/business";
import { getItineraryRouting, saveTour } from "@/features/tours/services";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";

it("opens a calendar event for editing and restores focus after closing", async () => {
  renderPlanner();
  const day = await screen.findByRole("group", { name: "January 1, 2027" });
  const button = within(day).getByRole("button", { name: /Hall/ });
  button.focus();
  fireEvent.click(button);
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(within(dialog).queryByRole("button", { name: "Move up" })).not.toBeInTheDocument();
  expect(within(dialog).queryByRole("button", { name: "Move down" })).not.toBeInTheDocument();
  fireEvent.blur(within(dialog).getByLabelText("Local start · America/Los_Angeles"), {
    target: { value: "2027-01-01T18:30" },
  });
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark as booked" }));
  expect(within(dialog).getByRole("checkbox", { name: "Mark as booked" })).toBeChecked();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(button).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.events[0]).toMatchObject({
    booked: true, startsAt: "2027-01-02T02:30:00.000Z",
  });
});

it("moves calendar events and rejects a drop onto an occupied date", async () => {
  renderPlanner();
  const firstDay = await screen.findByRole("group", { name: "January 1, 2027" });
  const event = within(firstDay).getByRole("button", { name: /Hall/ });
  const transfer = new Map<string, string>();
  const dataTransfer = {
    setData: (format: string, value: string) => { transfer.set(format, value); },
    getData: (format: string) => transfer.get(format) ?? "",
  };
  fireEvent.dragStart(event, { dataTransfer });
  fireEvent.dragOver(screen.getByRole("group", { name: "January 2, 2027" }), { dataTransfer });
  fireEvent.drop(screen.getByRole("group", { name: "January 2, 2027" }), { dataTransfer });
  expect(screen.getByRole("alert")).toHaveTextContent("already an event");
  fireEvent.drop(screen.getByRole("group", { name: "January 4, 2027" }), { dataTransfer });
  expect(within(screen.getByRole("group", { name: "January 4, 2027" })).getByRole("button", { name: /Hall/ })).toBeVisible();
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].dates).toEqual(["2027-01-02", "2027-01-04"]);
});

it("asks before moving a booked calendar event", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  renderPlanner();
  const firstDay = await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(within(firstDay).getByRole("button", { name: /Hall/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent.click(within(dialog).getByRole("checkbox", { name: "Mark as booked" }));
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  const transfer = new Map<string, string>();
  const dataTransfer = {
    setData: (format: string, value: string) => { transfer.set(format, value); },
    getData: (format: string) => transfer.get(format) ?? "",
  };
  fireEvent.dragStart(within(firstDay).getByRole("button", { name: /Hall/ }), { dataTransfer });
  const target = screen.getByRole("group", { name: "January 4, 2027" });
  fireEvent.drop(target, { dataTransfer });
  expect(within(firstDay).getByRole("button", { name: /Booked/ })).toBeVisible();
  confirm.mockReturnValue(true);
  fireEvent.drop(target, { dataTransfer });
  expect(within(target).getByRole("button", { name: /Booked/ })).toBeVisible();
  confirm.mockRestore();
});

it("shows and updates each incoming travel segment on its destination event", async () => {
  const club = { ...hall, id: "club", name: "Club" };
  const theater = { ...hall, id: "theater", name: "Theater" };
  const road: NonNullable<ReturnType<ItineraryRouting["roads"]["get"]>> = {
    distanceMeters: 0, durationSeconds: 0, legs: [[[-122.3, 47.6], [-122.3, 47.6]]],
  };
  jest.mocked(getItineraryRouting).mockResolvedValue({
    zones: new Map([[hall.id, "America/Los_Angeles"], [club.id, "America/Los_Angeles"], [theater.id, "America/Los_Angeles"]]),
    roads: new Map([[candidatePairKey(hall, club), road], [candidatePairKey(club, theater), road]]),
  });
  renderPlanner({ ...tour, input: { ...tour.input, desiredEvents: 3 }, candidates: [hall, club, theater] });
  const firstDay = await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(within(firstDay).getByRole("button", { name: /Hall/ }));
  let dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(within(dialog).getByText(/first stop/)).toBeVisible();
  expect(within(dialog).queryByLabelText(/Travel method/)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

  expect(screen.queryByText("Detailed event list")).not.toBeInTheDocument();

  fireEvent.click(within(screen.getByRole("group", { name: "January 2, 2027" })).getByRole("button", { name: /Club/ }));
  dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(within(dialog).getByRole("region", { name: "Travel from Hall to Club" })).toBeVisible();
  fireEvent.change(within(dialog).getByLabelText(/Travel method/), { target: { value: "air" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

  fireEvent.click(within(screen.getByRole("group", { name: "January 4, 2027" })).getByRole("button", { name: /Theater/ }));
  dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(within(dialog).getByRole("region", { name: "Travel from Club to Theater" })).toBeVisible();
  expect(within(dialog).getByLabelText(/Travel method/)).toHaveValue("road");
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2].itinerary?.legs.map((leg) => leg.mode)).toEqual(["air", "road"]);
});

it("shows the recalculated incoming travel after a calendar date change", async () => {
  const club = { ...hall, id: "club", name: "Club" };
  const road: NonNullable<ReturnType<ItineraryRouting["roads"]["get"]>> = {
    distanceMeters: 0, durationSeconds: 0, legs: [[[-122.3, 47.6], [-122.3, 47.6]]],
  };
  jest.mocked(getItineraryRouting).mockResolvedValue({
    zones: new Map([[hall.id, "America/Los_Angeles"], [club.id, "America/Los_Angeles"]]),
    roads: new Map([[candidatePairKey(hall, club), road], [candidatePairKey(club, hall), road]]),
  });
  renderPlanner({ ...tour, candidates: [hall, club] });
  const firstDay = await screen.findByRole("group", { name: "January 1, 2027" });
  const transfer = new Map<string, string>();
  const dataTransfer = {
    setData: (format: string, value: string) => { transfer.set(format, value); },
    getData: (format: string) => transfer.get(format) ?? "",
  };
  fireEvent.dragStart(within(firstDay).getByRole("button", { name: /Hall/ }), { dataTransfer });
  fireEvent.drop(screen.getByRole("group", { name: "January 4, 2027" }), { dataTransfer });
  const secondDay = screen.getByRole("group", { name: "January 2, 2027" });
  fireEvent.click(within(secondDay).getByRole("button", { name: /Club/ }));
  let dialog = screen.getByRole("dialog", { name: "Edit event" });
  await waitFor(() => { expect(within(dialog).getByText(/first stop/)).toBeVisible(); });
  expect(within(dialog).queryByLabelText(/Travel method/)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  fireEvent.click(within(screen.getByRole("group", { name: "January 4, 2027" })).getByRole("button", { name: /Hall/ }));
  dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(await within(dialog).findByRole("region", { name: "Travel from Club to Hall" })).toBeVisible();
  fireEvent.change(within(dialog).getByLabelText(/Travel method/), { target: { value: "air" } });
  expect(within(dialog).getByLabelText(/Travel method/)).toHaveValue("air");
});

it("allows changing travel and removing an event from its dialog", async () => {
  renderPlanner();
  const secondDay = await screen.findByRole("group", { name: "January 2, 2027" });
  fireEvent.click(within(secondDay).getByRole("button", { name: /Hall/ }));
  let dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent.change(within(dialog).getByLabelText("Travel method · Recommended: road"), { target: { value: "air" } });
  expect(within(dialog).getByLabelText("Travel method · Recommended: road")).toHaveValue("air");
  fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(within(screen.getByRole("group", { name: "January 1, 2027" })).getByRole("button", { name: /Hall/ }));
  dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent(dialog, new Event("cancel", { bubbles: true, cancelable: true }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("hides stale travel while changing city and preserves the local time in the new zone", async () => {
  const east = { ...hall, id: "east", name: "East Hall", cityId: "new-york", city: "New York, NY",
    longitude: -74, latitude: 40.7 };
  const pending = Promise.withResolvers<ItineraryRouting>();
  const easternRouting: ItineraryRouting = {
    zones: new Map([[hall.id, "America/Los_Angeles"], [east.id, "America/New_York"]]),
    roads: new Map([[candidatePairKey(hall, east), { distanceMeters: 1000, durationSeconds: 100,
      legs: [[[-122.3, 47.6], [-74, 40.7]]] }]]),
  };
  jest.mocked(getItineraryRouting).mockResolvedValueOnce(routing).mockReturnValueOnce(pending.promise);
  renderPlanner({ ...tour, candidates: [hall, east] });
  const secondDay = await screen.findByRole("group", { name: "January 2, 2027" });
  fireEvent.click(within(secondDay).getByRole("button", { name: /Hall/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  expect(within(dialog).getByLabelText(/Travel method/)).toBeInTheDocument();
  fireEvent.change(within(dialog).getByLabelText("City"), { target: { value: east.cityId } });
  await waitFor(() => { expect(within(dialog).queryByLabelText(/Travel method/)).not.toBeInTheDocument(); });
  expect(screen.getByRole("button", { name: "Save tour plan" })).toBeDisabled();
  await act(async () => { pending.resolve(easternRouting); await pending.promise; });
  await waitFor(() => { expect(within(dialog).getByLabelText("Local start · America/New_York")).toHaveValue("2027-01-02T20:00"); });
  fireEvent.blur(within(dialog).getByLabelText("Local start · America/New_York"), {
    target: { value: "2027-01-02T19:00" },
  });
  expect(within(dialog).getByLabelText("UTC start")).toHaveValue("2027-01-03T00:00");
});
