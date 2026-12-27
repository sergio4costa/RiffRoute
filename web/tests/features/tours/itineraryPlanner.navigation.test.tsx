import { hall, openEvent, renderPlanner, tour } from "./itineraryPlannerSupport";
import { ItineraryEventCard } from "@/features/tours/components/ItineraryEventCard";
import { ItineraryLegCard } from "@/features/tours/components/ItineraryLegCard";
import { getItineraryRouting, saveTour } from "@/features/tours/services";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

it("asks before discarding itinerary changes or regenerating bookings", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const { close, editCandidates } = renderPlanner();
  await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit cities & candidates" }));
  fireEvent.click(screen.getByRole("button", { name: "Regenerate itinerary" }));
  expect(close).not.toHaveBeenCalled();
  expect(editCandidates).not.toHaveBeenCalled();
  expect(getItineraryRouting).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Edit cities & candidates" }));
  expect(editCandidates).toHaveBeenCalledTimes(1);
  confirm.mockRestore();
});

it("regenerates a booked itinerary only after confirmation", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  renderPlanner();
  const first = await openEvent("January 1, 2027");
  fireEvent.click(within(first).getByRole("checkbox", { name: "Mark as booked" }));
  fireEvent.click(within(first).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Regenerate itinerary" }));
  await waitFor(() => { expect(getItineraryRouting).toHaveBeenCalledTimes(2); });
  const regenerated = await openEvent("January 1, 2027");
  expect(within(regenerated).getByRole("checkbox", { name: "Mark as booked" })).not.toBeChecked();
  confirm.mockRestore();
});

it("rejects nonexistent local times and asks before changing a booked venue", () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const update = jest.fn();
  const error = jest.fn();
  const alternative = { ...hall, id: "club", name: "Club" };
  const event = { id: "10000000-0000-4000-8000-000000000001", candidateId: hall.id,
    startsAt: "2027-03-14T04:00:00.000Z", timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true };
  const { rerender } = render(<ItineraryEventCard event={event} index={0} total={2} candidates={[hall, alternative]}
    loading={false} onUpdate={update} onRemove={jest.fn()} onError={error} />);
  fireEvent.change(screen.getByLabelText("Venue"), { target: { value: alternative.id } });
  expect(update).not.toHaveBeenCalled();
  confirm.mockReturnValue(true);
  fireEvent.change(screen.getByLabelText("Venue"), { target: { value: alternative.id } });
  expect(update).toHaveBeenCalledWith({ candidateId: alternative.id, booked: false });
  update.mockClear();
  rerender(<ItineraryEventCard event={{ ...event, booked: false }} index={0} total={2} candidates={[hall, alternative]}
    loading={false} onUpdate={update} onRemove={jest.fn()} onError={error} />);
  const local = screen.getByLabelText("Local start · America/Los_Angeles");
  fireEvent.change(local, { target: { value: "2027-03-14T02:30" } });
  fireEvent.blur(local);
  expect(error).toHaveBeenCalledWith(expect.stringContaining("does not exist"));
  expect(local).toHaveValue("2027-03-13T20:00");
  expect(update).not.toHaveBeenCalled();
  confirm.mockRestore();
});

it("disables road travel when no road route exists", () => {
  const onModeChange = jest.fn();
  render(<ItineraryLegCard leg={{ fromEventId: "a", toEventId: "b", roadDistanceMeters: null,
    roadDurationSeconds: null, mode: "air" }} origin={hall} destination={{ ...hall, id: "club" }}
  overheadMinutes={120} onModeChange={onModeChange} />);
  expect(screen.getByText("Road: Unavailable")).toBeVisible();
  expect(screen.getByRole("option", { name: "Road" })).toBeDisabled();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "air" } });
  expect(onModeChange).toHaveBeenCalledWith("air");
});

it("reports missing candidates and allows returning without discarding a plan", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const { close } = renderPlanner({ ...tour, candidates: [] }, false);
  fireEvent.click(screen.getByRole("button", { name: "Create itinerary" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("at least one venue candidate in each city");
  expect(getItineraryRouting).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(confirm).not.toHaveBeenCalled();
  confirm.mockRestore();
});

it("reports persistence failures and leaves the itinerary editable", async () => {
  jest.mocked(saveTour).mockRejectedValueOnce(new Error("This tour has changed"));
  const { close } = renderPlanner();
  await screen.findByRole("group", { name: "January 1, 2027" });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("This tour has changed");
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled();
});
