import { austin, input, list, save, tour } from "./toursDashboardSupport";
import { ToursApp } from "@/features/tours";
import { candidatePairKey, type ItineraryRouting, type TourRecord } from "@/features/tours/business";
import { useTourMap } from "@/features/tours/hooks";
import { getCities, getItineraryRouting, getNationalCities, getVenues } from "@/features/tours/services";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { houstonFixture, venueFixture } from "./venueFixtures";

it.each(["Plan Tour", "Edit Tour"])("adds a city to an existing itinerary through %s and protects assigned venues", async (entry) => {
  const dallas = { ...austin, id: "dallas", name: "Dallas", longitude: -96.8, latitude: 32.8 };
  const dallasVenue = { ...venueFixture, id: "dallas-hall", name: "Dallas Hall", longitude: -96.8, latitude: 32.8,
    addresses: [{ ...venueFixture.addresses[0], locality: "Dallas" }] };
  const hall = { id: venueFixture.id, name: venueFixture.name, cityId: houstonFixture.id,
    city: houstonFixture.label, region: houstonFixture.region, longitude: venueFixture.longitude, latitude: venueFixture.latitude };
  const club = { id: dallasVenue.id, name: dallasVenue.name, cityId: dallas.id, city: "Dallas, TX",
    region: dallas.region, longitude: dallasVenue.longitude, latitude: dallasVenue.latitude };
  const first = "10000000-0000-4000-8000-000000000001";
  const second = "10000000-0000-4000-8000-000000000002";
  const planned: TourRecord = {
    ...tour, input: { ...input, desiredEvents: 2,
      area: { type: "cities", cities: [houstonFixture.label], locations: [houstonFixture] } },
    dates: ["2027-01-01", "2027-01-02"], candidates: [hall], itinerary: {
      events: [
        { id: first, candidateId: hall.id, startsAt: "2027-01-02T02:00:00.000Z",
          timeZone: "America/Chicago", durationMinutes: 120, booked: true },
        { id: second, candidateId: hall.id, startsAt: "2027-01-03T02:00:00.000Z",
          timeZone: "America/Chicago", durationMinutes: 120, booked: false },
      ],
      legs: [{ fromEventId: first, toEventId: second, roadDistanceMeters: 0, roadDurationSeconds: 0, mode: "road" }],
      flightOverheadMinutes: 120,
    },
  };
  const routing: ItineraryRouting = {
    zones: new Map([[hall.id, "America/Chicago"], [club.id, "America/Chicago"]]),
    roads: new Map([
      [candidatePairKey(hall, hall), { distanceMeters: 0, durationSeconds: 0, legs: [[[-95.4, 29.75], [-95.4, 29.75]]] }],
      [candidatePairKey(hall, club), { distanceMeters: 400_000, durationSeconds: 14_400, legs: [[[-95.4, 29.75], [-96.8, 32.8]]] }],
    ]),
  };
  list.mockResolvedValue({ tours: [planned] });
  jest.mocked(getCities).mockResolvedValue([{ ...austin, id: "houston", name: "Houston" }, dallas]);
  jest.mocked(getNationalCities).mockResolvedValue([dallas]);
  jest.mocked(getVenues).mockResolvedValue([venueFixture, dallasVenue]);
  jest.mocked(getItineraryRouting).mockResolvedValue(routing);
  save.mockImplementation((savedId, version, draft) => Promise.resolve({
    ...draft, id: savedId, version: version + 1, updatedAt: planned.updatedAt,
  }));
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: entry }));
  if (entry === "Plan Tour") {
    await screen.findByRole("group", { name: "January 1, 2027" });
    fireEvent.click(screen.getByRole("button", { name: "Edit cities & candidates" }));
  }
  fireEvent.click(screen.getByRole("button", { name: `Remove ${hall.name} from candidates` }));
  expect(screen.getByRole("alert")).toHaveTextContent("Reassign this venue's events");
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Dallas" } });
  fireEvent.click(await screen.findByRole("button", { name: "Dallas TX" }));
  fireEvent.click(await screen.findByRole("button", { name: "Venues in Dallas, TX" }));
  fireEvent.click(within(await screen.findByRole("article", { name: dallasVenue.name }))
    .getByRole("button", { name: "Select as candidate" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue to tour plan" }));
  await screen.findByRole("group", { name: "January 2, 2027" });
  expect(save).not.toHaveBeenCalled();
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Edit cities & candidates" }));
  const formUnload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(formUnload);
  expect(formUnload.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Continue to tour plan" }));
  const secondDay = await screen.findByRole("group", { name: "January 2, 2027" });
  fireEvent.click(within(secondDay).getByRole("button", { name: /Hall/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit event" });
  fireEvent.change(within(dialog).getByLabelText("City"), { target: { value: dallas.id } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  await waitFor(() => { expect(screen.getByRole("button", { name: "Save tour plan" })).toBeEnabled(); });
  fireEvent.click(screen.getByRole("button", { name: "Save tour plan" }));
  await waitFor(() => { expect(save).toHaveBeenCalledTimes(1); });
  expect(save.mock.calls[0][2]).toMatchObject({
    input: { area: { cities: ["Houston, TX", "Dallas, TX"] } },
    itinerary: { events: [{ candidateId: hall.id, booked: true }, { candidateId: club.id, booked: false }] },
  });
  confirm.mockRestore();
});

  it("keeps selected city previews visible when a candidate adds its city to the tour", async () => {
    const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
    const dallas = { ...austin, id: "dallas", name: "Dallas", population: 1200000 };
    const dallasVenue = { ...venueFixture, id: "dallas-hall", name: "Dallas Hall",
      addresses: [{ ...venueFixture.addresses[0], locality: "Dallas", region: "US-TX" }] };
    jest.mocked(getCities).mockResolvedValue([houston, dallas]);
    jest.mocked(getVenues).mockResolvedValue([venueFixture, dallasVenue]);
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    await screen.findByRole("option", { name: "Texas" });
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
    fireEvent.click(await screen.findByRole("button", { name: "Venues in Dallas, TX" }));
    const houstonCard = await screen.findByRole("article", { name: venueFixture.name });
    expect(screen.getByRole("article", { name: "Dallas Hall" })).toBeVisible();
    fireEvent.click(within(houstonCard).getByRole("button", { name: "Select as candidate" }));
    expect(screen.getByRole("button", { name: "Venues in Dallas, TX" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(screen.getByRole("article", { name: "Dallas Hall" }))
      .getByRole("button", { name: "Select as candidate" }));
    expect(screen.getByRole("heading", { name: "Selected venue candidates (2)" })).toBeVisible();
    expect(screen.getByText("Dallas Hall · Dallas, TX")).toBeVisible();
  });

  it("requires an unambiguous city before selecting a venue candidate", async () => {
    const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
    const dallas = { ...austin, id: "dallas", name: "Dallas", population: 1200000 };
    jest.mocked(getCities).mockResolvedValue([houston, dallas]);
    jest.mocked(getVenues).mockResolvedValue([{ ...venueFixture, addresses: [
      venueFixture.addresses[0], { ...venueFixture.addresses[0], locality: "Dallas" },
    ] }]);
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    await screen.findByRole("option", { name: "Texas" });
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
    fireEvent.click(await screen.findByRole("button", { name: "Venues in Dallas, TX" }));
    fireEvent.click(await screen.findByRole("button", { name: "Select as candidate" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Select only one matching city");
    expect(screen.getByRole("heading", { name: "Selected venue candidates (0)" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Venues in Dallas, TX" }));
    fireEvent.click(screen.getByRole("button", { name: "Select as candidate" }));
    expect(screen.getByRole("heading", { name: "Selected venue candidates (1)" })).toBeVisible();
  });

  it("shows every filtered venue on the map and opens details for results on other pages", async () => {
    const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
    const venues = [...new Array<undefined>(14).keys()].map((index) => ({
      ...venueFixture, id: String(index), name: `Hall ${String(index).padStart(2, "0")}`,
    }));
    jest.mocked(getCities).mockResolvedValue([houston]);
    jest.mocked(getVenues).mockResolvedValue(venues);
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    await screen.findByRole("option", { name: "Texas" });
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
    expect(await screen.findByText("14 venue candidates found")).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(12);
    const mapCall = jest.mocked(useTourMap).mock.calls.at(-1);
    expect(mapCall?.[3]).toHaveLength(14);
    if (mapCall === undefined) throw new Error("Missing map callback");
    act(() => { mapCall[5](venues[13]); });
    expect(screen.getByRole("heading", { name: "Hall 13" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Back to venue results" }));
    expect(screen.getByText("Page 1 of 2")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next venues" }));
    expect(jest.mocked(useTourMap).mock.calls.at(-1)?.[3]).toHaveLength(14);
    fireEvent.change(screen.getByLabelText("Search venues"), { target: { value: "Hall 13" } });
    expect(jest.mocked(useTourMap).mock.calls.at(-1)?.[3]).toHaveLength(1);
  });
it("sets the maximum consecutive events from the manually requested event count", async () => {
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  fireEvent.click(screen.getByText("Choose your dates"));
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1–5" }));
  const count = screen.getByLabelText("Number of events");
  const consecutive = screen.getByLabelText("Maximum consecutive events");
  expect(count).toHaveValue(3);
  fireEvent.change(count, { target: { value: "3" } });
  expect(consecutive).toHaveAttribute("max", "3");
  expect(consecutive).toHaveValue(3);
  fireEvent.change(count, { target: { value: "20" } });
  expect(consecutive).toHaveAttribute("max", "5");
  expect(consecutive).toHaveValue(5);
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1" }));
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1–5" }));
  expect(count).toHaveValue(20);
});

it("preserves existing dates when scheduling rules change", async () => {
    list.mockResolvedValue({ tours: [tour] });
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Tour" }));
    fireEvent.click(screen.getByText(/Adjust proposed dates/));
    fireEvent.change(screen.getByLabelText(/Number of events/), { target: { value: "2" } });
    expect(screen.getByLabelText("Event 2")).toHaveValue("2027-01-04");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => { expect(save).toHaveBeenCalled(); });
    expect(save.mock.calls[0][2]).toMatchObject({ input: { desiredEvents: 2 }, dates: tour.dates });
  });
