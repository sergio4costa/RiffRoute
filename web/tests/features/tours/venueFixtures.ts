import { VENUE_RELEASE, type Venue, type VenueManifest } from "@/features/tours/business";

export const venueFixture: Venue = {
  id: "venue-one", name: "Test Music Hall", category: "music_venue", basicCategory: "music_venue",
  categories: ["performing_arts_venue", "music_venue"], longitude: -95.4, latitude: 29.75,
  confidence: 0.9, operatingStatus: "open",
  addresses: [{ freeform: "100 Main St", locality: "Houston", postcode: "77002", country: "US", region: "US-TX" }],
  websites: ["https://example.org"], socials: ["https://example.org/social"],
  emails: ["bookings@example.org"], phones: ["+17135551234"],
  sources: [{ dataset: "OpenStreetMap", record_id: "123", property: "", update_time: "2026-12-01" }],
};
const regions = "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
export const venueManifestFixture: VenueManifest = {
  release: VENUE_RELEASE, generatedAt: "2026-12-22T00:00:00Z", categories: ["music_venue"],
  sourceFiles: ["https://example.org/source.parquet"],
  regions: regions.map((region) => ({ region: `US-${region}`, count: region === "TX" ? 1 : 0 })),
};
export const houstonFixture = { id: "houston", label: "Houston, TX", region: "US-TX", longitude: -95.37, latitude: 29.76 };
export const texasFixture = { id: "texas", name: "Texas", region: "US-TX", subtype: "region" as const, population: null, longitude: -98, latitude: 31 };
