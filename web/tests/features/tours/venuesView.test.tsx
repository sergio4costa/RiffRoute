import { Wrapper } from "./venuesViewSupport";
import { useVenueCandidates } from "@/features/tours/hooks";
import { getCities, getVenueManifest, getVenues } from "@/features/tours/services";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { houstonFixture as city, venueManifestFixture as manifest, texasFixture as texas, venueFixture as venue } from "./venueFixtures";

it("does not add the same venue twice when selections occur together", () => {
  const { result } = renderHook(() => useVenueCandidates(undefined));
  act(() => {
    result.current.add(venue, city);
    result.current.add(venue, city);
  });
  expect(result.current.candidates).toHaveLength(1);
});

it("shows useful candidate details with friendly categories and hides unavailable capacity and price", async () => {
  render(<Wrapper />);
  expect(await screen.findByRole("article", { name: venue.name })).toBeVisible();
  expect(screen.getByText(/Requested capacity: 50/)).toHaveTextContent("availability");
  expect(screen.getByText("100 Main St, Houston, TX, 77002")).toBeVisible();
  expect(screen.queryByText(/Capacity:|Price:/)).not.toBeInTheDocument();
  expect(screen.getAllByText("Music Venue")[0]).toBeVisible();
  fireEvent.click(screen.getByText("Contacts & venue details"));
  expect(await screen.findByRole("link", { name: "https://example.org" })).toHaveAttribute("href", "https://example.org");
  expect(screen.getByText("bookings@example.org")).toBeVisible();
  expect(screen.getByText("+17135551234")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  expect(screen.getByLabelText("Focused venue")).toHaveTextContent(venue.name);
  expect(screen.getByRole("heading", { name: "Venue details" })).toBeVisible();
  expect(screen.queryByRole("button", { name: /Research with agent/ })).not.toBeInTheDocument();
  expect(screen.getByText("Category hierarchy")).toBeVisible();
  expect(screen.getByText("Category").nextElementSibling).toHaveTextContent("Music Venue");
  expect(screen.queryByText(/Primary category|Basic category|Overture existence confidence|Overture ID|Address countries/)).not.toBeInTheDocument();
  expect(screen.queryByText(venue.id)).not.toBeInTheDocument();
  expect(screen.getByText("Category hierarchy").nextElementSibling).toHaveTextContent("Performing Arts Venue · Music Venue");
  expect(screen.queryByText(/Source coordinates|Source:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/music_venue|performing_arts_venue/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Capacity:|Price:/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back to venue results" }));
  expect(screen.getByLabelText("Focused venue")).toBeEmptyDOMElement();
  expect(screen.getByRole("heading", { name: "Discover venues" })).toBeVisible();
  expect(getVenues).toHaveBeenCalledWith(["US-TX"], manifest, expect.any(AbortSignal));
});

it("paginates candidates and resets search results when the filter changes", async () => {
  jest.mocked(getVenues).mockResolvedValue([...new Array<undefined>(14).keys()].map((index) => ({
    ...venue, id: String(index), name: `Hall ${String(index).padStart(2, "0")}`,
  })));
  render(<Wrapper />);
  expect(await screen.findByText("14 venue candidates found")).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(12);
  expect(screen.getByRole("button", { name: "Previous venues" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next venues" }));
  expect(screen.getByText("Page 2 of 2")).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Next venues" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Previous venues" }));
  fireEvent.change(screen.getByLabelText("Search venues"), { target: { value: "Hall 13" } });
  expect(screen.getAllByRole("article")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Venue category"), { target: { value: "events" } });
  expect(screen.getByText("0 venue candidates found")).toBeVisible();
  expect(screen.getByText(/This does not mean the city has no venues/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Venue category"), { target: { value: "not-valid" } });
});

it("returns from venue details to the same city, filters and results page", async () => {
  jest.mocked(getVenues).mockResolvedValue([...new Array<undefined>(14).keys()].map((index) => ({
    ...venue, id: String(index), name: `Hall ${String(index).padStart(2, "0")}`,
  })));
  render(<Wrapper />);
  await screen.findByText("14 venue candidates found");
  fireEvent.change(screen.getByLabelText("Search venues"), { target: { value: "Hall" } });
  fireEvent.change(screen.getByLabelText("Venue category"), { target: { value: "all" } });
  fireEvent.click(screen.getByRole("button", { name: "Next venues" }));
  fireEvent.click(screen.getAllByRole("button", { name: "View venue & location" })[0]);
  expect(screen.getByLabelText("Focused venue")).toHaveTextContent("Hall 12");
  const back = screen.getByRole("button", { name: "Back to venue results" });
  expect(back.closest("header")).not.toBeNull();
  const content = screen.getByRole("article").parentElement;
  expect(content).toHaveClass("venue-panel-content");
  expect(content).not.toContainElement(back);
  expect(content?.previousElementSibling).toBe(back.closest("header"));
  fireEvent.click(back);
  expect(screen.getByLabelText("Focused venue")).toBeEmptyDOMElement();
  expect(screen.getByLabelText("Search venues")).toHaveValue("Hall");
  expect(screen.getByLabelText("Venue category")).toHaveValue("all");
  expect(screen.getByText("Page 2 of 2")).toBeVisible();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  expect(screen.getByText("Venues in Houston, TX")).toBeVisible();
});

it("suggests populous cities for a state and supports selected cities in multiple states", async () => {
  const { rerender } = render(<Wrapper input={{ type: "state", country: "United States", state: "Texas" }} state={texas} />);
  expect(await screen.findByText(/Venues in Houston/)).toHaveTextContent("Selecting a candidate also adds this city");
  expect(await screen.findByRole("article")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  expect(screen.getByLabelText("Focused venue")).toHaveTextContent(venue.name);
  const california = { ...city, id: "la", label: "Los Angeles, CA", region: "US-CA" };
  rerender(<Wrapper input={{ type: "cities", cities: [city.label, california.label], locations: [city, california] }} />);
  expect(screen.getByLabelText("Focused venue")).toBeEmptyDOMElement();
  await waitFor(() => { expect(getVenues).toHaveBeenLastCalledWith(["US-CA", "US-TX"], manifest, expect.any(AbortSignal)); });
});

it("combines venues from cities in different states", async () => {
  const losAngeles = { ...city, id: "la", label: "Los Angeles, CA", region: "US-CA" };
  const westVenue = { ...venue, id: "west", name: "West Hall",
    addresses: [{ ...venue.addresses[0], locality: "Los Angeles", region: "US-CA" }] };
  jest.mocked(getVenues).mockResolvedValue([venue, westVenue]);
  render(<Wrapper input={{ type: "cities", cities: [city.label, losAngeles.label], locations: [city, losAngeles] }} />);
  expect(await screen.findByRole("article", { name: venue.name })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: `Explore ${losAngeles.label}` }));
  expect(screen.getByRole("article", { name: venue.name })).toBeVisible();
  expect(screen.getByRole("article", { name: westVenue.name })).toBeVisible();
  expect(getVenues).toHaveBeenCalledWith(["US-CA", "US-TX"], manifest, expect.any(AbortSignal));
});

it("shows explicit errors and retries instead of presenting failed downloads as an empty catalog", async () => {
  jest.mocked(getVenues).mockRejectedValueOnce(new Error("State download failed")).mockResolvedValueOnce([venue]);
  render(<Wrapper />);
  expect(await screen.findByRole("alert")).toHaveTextContent("State download failed");
  expect(screen.queryByText("0 venue candidates found")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("article")).toBeVisible();
});

it("retries manifest failures before loading any state catalog", async () => {
  jest.mocked(getVenueManifest).mockRejectedValueOnce(new Error("Manifest unavailable")).mockResolvedValueOnce(manifest);
  render(<Wrapper />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Manifest unavailable");
  expect(getVenues).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("article")).toBeVisible();
});

it("retries suggested-city failures and does not invent cities with no population data", async () => {
  jest.mocked(getCities).mockRejectedValueOnce(new Error("Cities unavailable")).mockResolvedValueOnce([]);
  render(<Wrapper input={{ type: "state", country: "United States", state: "Texas" }} state={texas} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Cities unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/Add cities to explore their venues/)).toBeVisible();
  expect(getVenues).not.toHaveBeenCalled();
});

it("prompts for a state when no cities are selected", () => {
  render(<Wrapper input={{ type: "country", country: "United States" }} />);
  expect(screen.getByText(/select a state/)).toBeVisible();
});

it("renders missing contact fields without inventing links, photographs or prices", async () => {
  jest.mocked(getVenues).mockResolvedValue([{
    ...venue, name: "Unknown Venue", category: null, basicCategory: null, operatingStatus: null, confidence: null,
    websites: ["javascript:alert(1)"], socials: ["javascript:alert(1)"], emails: [], phones: [], sources: null,
    addresses: [{ ...venue.addresses[0], freeform: null, postcode: null }],
  }]);
  render(<Wrapper />);
  await screen.findByLabelText("Venue category");
  fireEvent.change(screen.getByLabelText("Venue category"), { target: { value: "all" } });
  expect((await screen.findAllByText("Unclassified"))[0]).toBeVisible();
  fireEvent.click(screen.getByText("Contacts & venue details"));
  expect(screen.queryByText("Overture existence confidence")).not.toBeInTheDocument();
  expect(screen.getByText("javascript:alert(1)")).not.toHaveAttribute("href");
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.queryByText("Phone")).not.toBeInTheDocument();
});

it("hides technical provenance and coordinates even when present in the Overture record", async () => {
  jest.mocked(getVenues).mockResolvedValue([{
    ...venue, websites: null, socials: null, phones: null, emails: null,
    sources: [
      { dataset: "meta", property: "names", record_id: "123", update_time: "2026-12-01" },
      { dataset: "Overture", property: "confidence", record_id: null },
      { dataset: "Overture-signals", property: "operating_status", record_id: null },
    ],
  }]);
  render(<Wrapper />);
  await screen.findByRole("article");
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  expect(screen.queryByText(/Source:|Source coordinates/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Record 123|Updated 2026-12-01/)).not.toBeInTheDocument();
  expect(screen.queryByText(venue.id)).not.toBeInTheDocument();
  expect(screen.queryByText("Websites")).not.toBeInTheDocument();
});
