import { z } from "zod";
import { venueCatalogSchema, venueManifestSchema, type Venue, type VenueManifest } from "../business";
import { OVERTURE_MANIFEST_FILE, US_COUNTRY_CODE, US_REGION_COUNT, US_REGION_PATTERN, VENUE_CATALOG_PATH } from "@/constants";

const regionSchema = z.string().regex(US_REGION_PATTERN);

export const getVenueManifest = async (signal: AbortSignal): Promise<VenueManifest> => {
  const response = await fetch(`${VENUE_CATALOG_PATH}/${OVERTURE_MANIFEST_FILE}`, { signal });
  if (!response.ok) throw new Error("Unable to load the Overture venue catalog.");
  const body: unknown = await response.json();
  const manifest = venueManifestSchema.parse(body);
  if (new Set(manifest.regions.map((entry) => entry.region)).size !== US_REGION_COUNT) {
    throw new Error("The venue catalog has inconsistent state coverage.");
  }
  return manifest;
};

export const getVenues = async (
  regions: readonly string[], manifest: VenueManifest, signal: AbortSignal,
): Promise<Venue[]> => {
  const venues: Venue[] = [];
  for (const region of [...new Set(regions)].sort()) {
    const validRegion = regionSchema.parse(region);
    const expected = manifest.regions.find((entry) => entry.region === validRegion);
    if (expected === undefined) throw new Error(`No venue catalog is available for ${validRegion}.`);
    const response = await fetch(`${VENUE_CATALOG_PATH}/${validRegion}.json`, { signal });
    if (!response.ok) throw new Error(`Unable to load venues for ${validRegion}.`);
    const body: unknown = await response.json();
    const catalog = venueCatalogSchema.parse(body);
    if (catalog.region !== validRegion || catalog.venues.length !== expected.count
      || new Set(catalog.venues.map((venue) => venue.id)).size !== expected.count
      || catalog.venues.some((venue) => venue.addresses.length === 0
        || venue.addresses.some((address) => address.country !== US_COUNTRY_CODE || address.region !== validRegion))) {
      throw new Error(`The venue catalog for ${validRegion} is inconsistent. Please refresh and try again.`);
    }
    venues.push(...catalog.venues);
  }
  const unique = new Map<string, Venue>();
  for (const venue of venues) {
    const previous = unique.get(venue.id);
    unique.set(venue.id, previous === undefined ? venue : {
      ...previous, addresses: [...previous.addresses, ...venue.addresses],
    });
  }
  return [...unique.values()];
};
