/** @jest-environment node */
import {
  filterVenues, normalizeLocality, safeVenueLink, suggestedVenueCities, venueCategoryLabel, venueMapLocation, venueMatchesCities,
} from "@/features/tours/business/venues";
import { venueFixture as venue, houstonFixture as city } from "./venueFixtures";

it.each([
  ["music_venue", "Music Venue"],
  ["event_venue", "Event Venue"],
  ["performing_arts_venue", "Performing Arts Venue"],
  ["theatre_venue", "Theatre Venue"],
  ["amphitheater", "Amphitheater"],
  ["arts_and_entertainment", "Arts & Entertainment"],
  ["community_event_space", "Community Event Space"],
  ["constructor", "Constructor"],
  [" music_venue ", "Music Venue"],
  ["", "Unclassified"],
  ["___", "Unclassified"],
  [null, "Unclassified"],
])("formats venue category %s as %s", (category, label) => {
  expect(venueCategoryLabel(category)).toBe(label);
});

it("matches recorded city and state without treating nearby cities as matches", () => {
  expect(normalizeLocality("  HOUSTON   Heights ")).toBe("houston heights");
  expect(venueMatchesCities(venue, [city])).toBe(true);
  expect(venueMatchesCities(venue, [{ ...city, label: "Houston" }])).toBe(true);
  expect(venueMatchesCities(venue, [{ ...city, region: "US-MN" }])).toBe(false);
  expect(venueMatchesCities(venue, [{ ...city, label: "Austin, TX" }])).toBe(false);
  expect(venueMatchesCities({ ...venue, addresses: [
    { ...venue.addresses[0], country: "CA" }, { ...venue.addresses[0], locality: null },
  ] }, [city])).toBe(false);
});

it("filters closed places, categories, names and addresses but never invents capacity", () => {
  const theatre = { ...venue, id: "theatre", name: "A Theatre", category: "theatre_venue", basicCategory: null, categories: null };
  const events = { ...venue, id: "events", category: "event_venue", basicCategory: null, categories: [] };
  const unclassified = { ...venue, id: "unknown", category: null, basicCategory: null, categories: null };
  const input = [venue, theatre, events, unclassified,
    { ...venue, id: "closed", operatingStatus: "permanently_closed" },
    { ...venue, id: "zero", confidence: 0 },
    { ...venue, id: "nearby", addresses: [{ ...venue.addresses[0], locality: "Austin" }] }];
  expect(filterVenues(input, [city], "", "all")).toHaveLength(4);
  expect(filterVenues(input, [city], "", "music")).toEqual([venue]);
  expect(filterVenues(input, [city], "", "events")).toEqual([events]);
  expect(filterVenues(input, [city], "", "performing-arts")).toEqual([theatre, venue]);
  expect(filterVenues(input, [city], "a theatre", "all")).toEqual([theatre]);
  expect(filterVenues([venue], [city], "main st", "all")).toEqual([venue]);
  expect(filterVenues([{ ...venue, addresses: [{ ...venue.addresses[0], freeform: null }] }], [city], "nothing", "all")).toEqual([]);
  expect(filterVenues([{ ...venue, id: "b" }, { ...venue, id: "a" }], [city], "", "all").map((item) => item.id)).toEqual(["a", "b"]);
});

it("suggests up to five populated cities without including missing populations", () => {
  const cities = [0, 1, 2, 3, 4, 5].map((index) => ({
    id: String(index), name: `City ${index}`, region: "US-TX", subtype: "locality" as const,
    longitude: -95, latitude: 29, population: index + 1,
  }));
  expect(suggestedVenueCities([...cities, { ...cities[0], population: null }, { ...cities[0], population: 0 }]))
    .toHaveLength(5);
  expect(suggestedVenueCities(cities)[0].label).toBe("City 5, TX");
  expect(suggestedVenueCities([{ ...cities[0], name: "B" }, { ...cities[0], name: "A" }])[0].label).toBe("A, TX");
});

it("maps recorded coordinates and renders only safe external links", () => {
  expect(venueMapLocation(venue)).toMatchObject({ label: venue.name, longitude: venue.longitude, region: "US-TX" });
  expect(() => venueMapLocation({ ...venue, addresses: [] })).toThrow("no recorded US state");
  expect(safeVenueLink("https://example.org")).toBe("https://example.org");
  expect(safeVenueLink("http://example.org")).toBe("http://example.org");
  expect(safeVenueLink("javascript:alert(1)")).toBeUndefined();
  expect(safeVenueLink("not a URL")).toBeUndefined();
});
