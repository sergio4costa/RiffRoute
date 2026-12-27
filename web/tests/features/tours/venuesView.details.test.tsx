import { area, Wrapper } from "./venuesViewSupport";
import type { TourInput } from "@/features/tours/business";
import { VenueCard } from "@/features/tours/components/VenueCard";
import { getVenues, getVenueWebsites } from "@/features/tours/services";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { houstonFixture as city, venueFixture as venue } from "./venueFixtures";

it("combines selected cities and clears focused venues when the selection changes", async () => {
  const other = { ...city, id: "austin", label: "Austin, TX", longitude: -97, latitude: 30 };
  const otherVenue = { ...venue, id: "austin-hall", name: "Austin Hall",
    addresses: [{ ...venue.addresses[0], locality: "Austin" }] };
  jest.mocked(getVenues).mockResolvedValue([venue, otherVenue]);
  const input: TourInput["area"] = { type: "cities", cities: [city.label, other.label], locations: [city, other] };
  const { rerender } = render(<Wrapper input={input} />);
  expect(await screen.findByRole("article", { name: venue.name })).toBeVisible();
  expect(screen.queryByRole("article", { name: otherVenue.name })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  fireEvent.click(screen.getByRole("button", { name: `Explore ${other.label}` }));
  expect(screen.getByLabelText("Focused venue")).toBeEmptyDOMElement();
  expect(screen.getByRole("article", { name: otherVenue.name })).toBeVisible();
  expect(screen.getByRole("article", { name: venue.name })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search venues"), { target: { value: "not found" } });
  fireEvent.click(screen.getByRole("button", { name: `Explore ${city.label}` }));
  expect(screen.getByLabelText("Search venues")).toHaveValue("");
  expect(screen.queryByRole("article", { name: venue.name })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: `Explore ${other.label}` }));
  expect(screen.getByText("Select one or more cities to explore venues.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: `Explore ${city.label}` }));
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  rerender(<Wrapper input={area} />);
  expect(screen.getByLabelText("Focused venue")).toHaveTextContent(venue.name);
  expect(screen.getByRole("article", { name: venue.name })).toBeVisible();
});

it("shows unknown category hierarchy but hides country metadata in selected venue details", async () => {
  jest.mocked(getVenues).mockResolvedValue([{ ...venue, categories: null,
    addresses: [venue.addresses[0], { ...venue.addresses[0], country: null }] }]);
  render(<Wrapper />);
  fireEvent.click(await screen.findByRole("button", { name: "View venue & location" }));
  expect(screen.queryByText("Address countries")).not.toBeInTheDocument();
  expect(screen.queryByText("US, Unknown")).not.toBeInTheDocument();
  expect(screen.getByText("Category hierarchy").nextElementSibling).toHaveTextContent("Unknown");
});

it.each([
  ["music_venue", "event_venue", "Music Venue"],
  [null, "event_venue", "Event Venue"],
  ["", "music_venue", "Music Venue"],
  ["   ", "music_venue", "Music Venue"],
  [null, null, "Unclassified"],
])("uses primary category %s then basic %s consistently in badge and details", (category, basicCategory, label) => {
  render(<QueryClientProvider client={new QueryClient()}>
    <VenueCard venue={{ ...venue, category, basicCategory }} onShowMap={jest.fn()} candidate={false} onToggleCandidate={jest.fn()} selected />
  </QueryClientProvider>);
  expect(screen.getByText("Category").nextElementSibling).toHaveTextContent(label);
  expect(screen.getByRole("article").querySelector(".venue-category")).toHaveTextContent(label);
  expect(screen.queryByText(/Primary category|Basic category/)).not.toBeInTheDocument();
});

it("checks only opened venue details and never shows pending or unreachable websites", async () => {
  jest.mocked(getVenueWebsites).mockImplementationOnce(() => new Promise(() => {}));
  const { unmount } = render(<Wrapper />);
  await screen.findByRole("article");
  expect(getVenueWebsites).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "https://example.org" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View venue & location" }));
  expect(await screen.findByText("Checking websites...")).toBeVisible();
  expect(getVenueWebsites).toHaveBeenCalledWith("US-TX", venue.id, expect.any(AbortSignal));
  expect(screen.queryByRole("link", { name: "https://example.org" })).not.toBeInTheDocument();
  unmount();
  jest.mocked(getVenueWebsites).mockResolvedValue({ websites: [], unavailable: 1, timedOut: 0 });
  render(<Wrapper />);
  fireEvent.click(await screen.findByRole("button", { name: "View venue & location" }));
  expect(await screen.findByText("Some websites could not be verified and were hidden.")).toBeVisible();
  expect(screen.queryByText("Websites")).not.toBeInTheDocument();
});

it("reports timed-out website checks separately and allows retrying", async () => {
  jest.mocked(getVenueWebsites).mockResolvedValueOnce({ websites: [], unavailable: 1, timedOut: 1 });
  render(<Wrapper />);
  fireEvent.click(await screen.findByRole("button", { name: "View venue & location" }));
  expect(await screen.findByText(/website checks timed out/)).toBeVisible();
  expect(screen.queryByText("Some websites could not be verified and were hidden.")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("link", { name: "https://example.org" })).toBeVisible();
});

it("keeps websites hidden on verification failure and allows retrying without leaving the venue", async () => {
  jest.mocked(getVenueWebsites).mockRejectedValueOnce(new Error("Verification unavailable"));
  render(<Wrapper />);
  fireEvent.click(await screen.findByRole("button", { name: "View venue & location" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Links remain hidden");
  expect(screen.queryByText("Websites")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("link", { name: "https://example.org" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Venue details" })).toBeVisible();
});

it("does not check missing websites or addresses when expanding venue contacts", () => {
  render(<QueryClientProvider client={new QueryClient()}>
    <VenueCard venue={{ ...venue, websites: null, addresses: [] }} onShowMap={jest.fn()} candidate={false} onToggleCandidate={jest.fn()} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByText("Contacts & venue details"));
  expect(getVenueWebsites).not.toHaveBeenCalled();
});
