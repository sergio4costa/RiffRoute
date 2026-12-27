import { austin, input, list, save, tour } from "./toursDashboardSupport";
import { ToursApp } from "@/features/tours";
import { candidatePairKey, type ItineraryRouting } from "@/features/tours/business";
import { useTourMap } from "@/features/tours/hooks";
import { getCities, getItineraryRouting, getVenues } from "@/features/tours/services";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { houstonFixture, venueFixture } from "./venueFixtures";

it("confirms before leaving the planner through the workspace navigation", async () => {
  list.mockResolvedValue({ tours: [tour] });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Plan Tour" }));
  expect(screen.getByRole("heading", { name: "Tour · Tour plan" })).toBeVisible();
  await waitFor(() => { expect(screen.getByRole("button", { name: "Tours" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Tours" }));
  expect(screen.getByRole("heading", { name: "Tour · Tour plan" })).toBeVisible();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Tours" }));
  expect(screen.getByRole("heading", { name: "Tour plans" })).toBeVisible();
  confirm.mockRestore();
});

it("protects changed form data on both exits and browser navigation, without warning for unchanged data", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create your first tour" }));
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "temporary search" } });
  fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Create your first tour" }));
  fireEvent.change(screen.getByLabelText(/What’s the tour called/), { target: { value: "Unsaved" } });
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
  fireEvent.click(screen.getByRole("button", { name: "Tours" }));
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("heading", { name: "Create tour" })).toBeVisible();
  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Tours" }));
  expect(screen.getByRole("heading", { name: "Tour plans" })).toBeVisible();
  confirm.mockRestore();
});

it("automatically builds a calendar for an existing tour without an itinerary", async () => {
  const hall = { id: venueFixture.id, name: venueFixture.name, cityId: houstonFixture.id,
    city: houstonFixture.label, region: houstonFixture.region, longitude: venueFixture.longitude, latitude: venueFixture.latitude };
  list.mockResolvedValue({ tours: [{ ...tour, dates: [], candidates: [hall], input: {
    ...input, desiredEvents: 2, area: { type: "cities", cities: [houstonFixture.label], locations: [houstonFixture] },
  } }] });
  const pending = Promise.withResolvers<ItineraryRouting>();
  jest.mocked(getItineraryRouting).mockReturnValueOnce(pending.promise);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Plan Tour" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Building your itinerary");
  await act(async () => {
    pending.resolve({ zones: new Map([[hall.id, "America/Chicago"]]),
      roads: new Map([[candidatePairKey(hall, hall), { distanceMeters: 0, durationSeconds: 0,
        legs: [[[hall.longitude, hall.latitude], [hall.longitude, hall.latitude]]] }]]) });
    await pending.promise;
  });
  expect(await screen.findByRole("group", { name: "January 1, 2027" })).toBeVisible();
  expect(save).not.toHaveBeenCalled();
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
});

it("explains missing candidates instead of leaving an existing tour on a blank planner", async () => {
  list.mockResolvedValue({ tours: [{ ...tour, dates: [], candidates: [], input: {
    ...input, desiredEvents: 2, area: { type: "cities", cities: [houstonFixture.label], locations: [houstonFixture] },
  } }] });
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Plan Tour" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Select at least one venue candidate in each city");
  expect(screen.getByRole("button", { name: "Edit cities & candidates" })).toBeEnabled();
  expect(getItineraryRouting).not.toHaveBeenCalled();
});

it("distinguishes undated tours from tours with one proposed event", async () => {
  list.mockResolvedValue({ tours: [
    { ...tour, dates: ["2027-01-02"] },
    { ...tour, id: "7032321a-853f-484d-b48c-766c85cb4030", dates: [] },
  ] });
  render(<ToursApp />);
  expect(await screen.findByText("1 proposed event")).toBeVisible();
  expect(screen.getByText("Dates not planned")).toBeVisible();
});

it("creates a tour with a selected city and no proposed dates", async () => {
  render(<ToursApp />);
  expect(await screen.findByText(/No tours yet/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Create your first tour" }));
  fireEvent.change(screen.getByLabelText(/What’s the tour called/), { target: { value: "Tour" } });
  fireEvent.click(screen.getByText("Choose your dates"));
  fireEvent.click(screen.getByRole("button", { name: /^Choose January 1$/ }));
  expect(screen.getByText("Jan 1, 2027 - select an end date")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1–5" }));
  expect(screen.getByText("Jan 1, 2027 - Jan 5, 2027")).toBeVisible();
  await screen.findByRole("option", { name: "Texas" });
  fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Austin" } });
  fireEvent.click(await screen.findByRole("button", { name: "Austin TX" }));
  expect(await screen.findByText("1 city selected")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Maximum consecutive events"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Create my tour" }));
  await waitFor(() => { expect(save).toHaveBeenCalledTimes(1); });
  expect(save.mock.calls[0][2]).toMatchObject({
    input: { ...input, desiredEvents: 3, restDays: 2, area: { type: "cities", cities: ["Austin, TX"] } },
    dates: [], candidates: [],
  });
});

it("places city-scoped results beside the map and switches explorer panels without saving", async () => {
    const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
    const dallas = { ...austin, id: "dallas", name: "Dallas", population: 1200000 };
    jest.mocked(getCities).mockResolvedValue([houston, dallas]);
    jest.mocked(getVenues).mockResolvedValue([venueFixture]);
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    await screen.findByRole("option", { name: "Texas" });
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
    const cityButton = await screen.findByRole("button", { name: "Venues in Houston, TX" });
    expect(cityButton).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("article", { name: venueFixture.name })).toBeVisible();
    const map = screen.getByRole("complementary", { name: "Tour area map" });
    const results = screen.getByRole("region", { name: "Discover venues" });
    expect(map.parentElement).toBe(results.parentElement);
    fireEvent.click(screen.getByRole("button", { name: "Venues in Dallas, TX" }));
    expect(screen.getByRole("article", { name: venueFixture.name })).toBeVisible();
    expect(screen.getByRole("button", { name: "Venues in Dallas, TX" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(cityButton);
    expect(await screen.findByText("0 venue candidates found")).toBeVisible();
    fireEvent.click(cityButton);
    fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
    expect(screen.getByRole("heading", { name: "Venue details" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Map" })).toHaveAttribute("aria-pressed", "true");
    expect(jest.mocked(useTourMap).mock.calls.at(-1)?.[2]).toMatchObject({
      id: venueFixture.id, longitude: venueFixture.longitude, latitude: venueFixture.latitude,
    });
    fireEvent.click(screen.getByRole("button", { name: "Cities" }));
    expect(screen.getByRole("button", { name: "Cities" })).toHaveAttribute("aria-pressed", "true");
    expect(save).not.toHaveBeenCalled();
});

it("keeps candidate selections across filters and saves them with a suggested city", async () => {
  save.mockImplementation((savedId, version, draft) => Promise.resolve({
    ...tour, ...draft, id: savedId, version: version + 1,
  }));
  const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
  const second = { ...venueFixture, id: "venue-two", name: "Second Hall" };
  jest.mocked(getCities).mockResolvedValue([houston]);
  jest.mocked(getVenues).mockResolvedValue([venueFixture, second]);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  fireEvent.change(screen.getByLabelText(/What’s the tour called/), { target: { value: "Tour" } });
  fireEvent.click(screen.getByText("Choose your dates"));
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1–5" }));
  await screen.findByRole("option", { name: "Texas" });
  fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
  const first = await screen.findByRole("article", { name: venueFixture.name });
  fireEvent.click(within(first).getByRole("button", { name: "Select as candidate" }));
  expect(screen.getByRole("button", { name: "Map" })).toHaveAttribute("aria-pressed", "true");
  expect(jest.mocked(useTourMap).mock.calls.at(-1)?.[2]).toMatchObject({
    id: venueFixture.id, longitude: venueFixture.longitude, latitude: venueFixture.latitude,
  });
  expect(screen.queryByRole("heading", { name: "Venue details" })).not.toBeInTheDocument();
  expect(await screen.findByText("1 city selected")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search venues"), { target: { value: "Second" } });
  fireEvent.click(within(await screen.findByRole("article", { name: second.name }))
    .getByRole("button", { name: "Select as candidate" }));
  expect(screen.getByRole("heading", { name: "Selected venue candidates (2)" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remove Houston, TX" }));
  expect(screen.getAllByRole("alert")[0]).toHaveTextContent("Remove this city's venue candidates");
  list.mockImplementation(() => Promise.resolve({ tours: save.mock.calls[0] === undefined
    ? [] : [{ ...tour, ...save.mock.calls[0][2] }] }));
  fireEvent.click(screen.getByRole("button", { name: "Create my tour" }));
  await waitFor(() => { expect(save).toHaveBeenCalledTimes(1); });
  expect(save.mock.calls[0][2]).toMatchObject({
    dates: [], input: { area: { cities: ["Houston, TX"] } },
    candidates: [{ id: venueFixture.id, cityId: "houston" }, { id: second.id, cityId: "houston" }],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Edit cities & candidates" }));
  expect(screen.getByRole("heading", { name: "Selected venue candidates (2)" })).toBeVisible();
  const savedVenue = await screen.findByRole("article", { name: venueFixture.name });
  expect(within(savedVenue).getByRole("button", { name: "Remove candidate" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(within(savedVenue).getByRole("button", { name: "Remove candidate" }));
  expect(screen.getByRole("heading", { name: "Selected venue candidates (1)" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: `Remove ${second.name} from candidates` }));
  expect(screen.getByRole("heading", { name: "Selected venue candidates (0)" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Remove Houston, TX" }));
  expect(screen.getByText("No venues selected yet.")).toBeVisible();
});
