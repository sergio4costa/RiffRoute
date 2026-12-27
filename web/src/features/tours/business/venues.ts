import { z } from "zod";
import { populousCities, toSelectedLocation, type Division, type SelectedLocation } from "./geography.ts";
import {
  EVENT_VENUE_CATEGORY, EXCLUDED_VENUE_CONFIDENCE, LOCALITY_LOCALE, LOCALITY_NORMALIZATION_FORM, MAX_LATITUDE, MAX_LONGITUDE,
  MIN_LATITUDE, MIN_LONGITUDE, MUSIC_VENUE_CATEGORY, PERFORMING_ARTS_CATEGORIES, PERMANENTLY_CLOSED_STATUS,
  SAFE_VENUE_LINK_PROTOCOL_PATTERN, US_COUNTRY_CODE, US_REGION_COUNT, US_REGION_PATTERN,
  US_STATE_LABEL_SUFFIX_PATTERN, UNCLASSIFIED_VENUE_CATEGORY_LABEL, VENUE_CATEGORY_LABELS, VENUE_FILTER, VENUE_RELEASE, type VenueCategoryFilter,
} from "#constants";
export { VENUE_RELEASE, VENUE_PAGE_SIZE, VENUE_CATEGORIES, type VenueCategoryFilter } from "#constants";

const nullableText = z.string().nullable();
export const venueAddressSchema = z.object({
  freeform: nullableText, locality: nullableText, postcode: nullableText,
  region: nullableText, country: nullableText,
});
export const venueSchema = z.object({
  id: z.string().min(1), name: z.string().trim().min(1),
  basicCategory: nullableText, category: nullableText, categories: z.array(z.string()).nullable(),
  longitude: z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE), latitude: z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
  confidence: z.number().min(0).max(1).nullable(), operatingStatus: nullableText,
  addresses: z.array(venueAddressSchema),
  websites: z.array(z.string()).nullable(), socials: z.array(z.string()).nullable(),
  emails: z.array(z.string()).nullable(), phones: z.array(z.string()).nullable(),
  sources: z.array(z.object({
    dataset: z.string(), record_id: nullableText, property: z.string(),
    update_time: z.string().nullable().optional(),
  })).nullable(),
});
export type Venue = z.infer<typeof venueSchema>;
export const venueCatalogSchema = z.object({
  release: z.literal(VENUE_RELEASE), region: z.string().regex(US_REGION_PATTERN),
  venues: z.array(venueSchema),
});
export const venueManifestSchema = z.object({
  release: z.literal(VENUE_RELEASE), generatedAt: z.iso.datetime(),
  sourceFiles: z.array(z.url()).min(1), categories: z.array(z.string()),
  regions: z.array(z.object({ region: z.string().regex(US_REGION_PATTERN), count: z.number().int().nonnegative() })).length(US_REGION_COUNT),
});
export type VenueManifest = z.infer<typeof venueManifestSchema>;

export const venueCategoryLabel = (category: string | null): string => {
  const value = category?.trim() ?? "";
  return VENUE_CATEGORY_LABELS.get(value) ?? (value.split("_").filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ") || UNCLASSIFIED_VENUE_CATEGORY_LABEL);
};

export const venueDisplayCategoryLabel = (venue: Pick<Venue, "category" | "basicCategory">): string =>
  venueCategoryLabel(venue.category?.trim() || venue.basicCategory);

export const normalizeLocality = (value: string): string =>
  value.normalize(LOCALITY_NORMALIZATION_FORM).trim().replace(/\s+/g, " ").toLocaleLowerCase(LOCALITY_LOCALE);

export const suggestedVenueCities = (cities: readonly Division[]): SelectedLocation[] =>
  populousCities(cities).map(toSelectedLocation);

export const venueMatchesCities = (venue: Venue, cities: readonly SelectedLocation[]): boolean =>
  venue.addresses.some((address) => {
    if (address.country !== US_COUNTRY_CODE || address.locality === null) return false;
    const locality = normalizeLocality(address.locality);
    return cities.some((city) => address.region === city.region
      && locality === normalizeLocality(city.label.replace(US_STATE_LABEL_SUFFIX_PATTERN, "")));
  });

export const filterVenues = (
  venues: readonly Venue[], cities: readonly SelectedLocation[], search: string, category: VenueCategoryFilter,
): Venue[] => {
  const normalized = normalizeLocality(search);
  return venues.filter((venue) => venue.operatingStatus !== PERMANENTLY_CLOSED_STATUS && venue.confidence !== EXCLUDED_VENUE_CONFIDENCE
    && venueMatchesCities(venue, cities)
    && (normalized === "" || normalizeLocality(venue.name).includes(normalized)
      || venue.addresses.some((address) => normalizeLocality(address.freeform ?? "").includes(normalized)))
    && matchesCategory(venue, category))
    .sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
};

export const venueMapLocation = (venue: Venue): SelectedLocation => {
  const address = venue.addresses.find((address) => address.country === US_COUNTRY_CODE && address.region !== null);
  if (address === undefined || address.region === null) throw new Error("The venue has no recorded US state.");
  return { id: venue.id, label: venue.name, region: address.region, longitude: venue.longitude, latitude: venue.latitude };
};

export const safeVenueLink = (value: string): string | undefined => {
  const parsed = z.url({ protocol: SAFE_VENUE_LINK_PROTOCOL_PATTERN }).safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

const matchesCategory = (venue: Venue, filter: VenueCategoryFilter): boolean => {
  if (filter === VENUE_FILTER.all) return true;
  const categories = [venue.category, venue.basicCategory, ...(venue.categories ?? [])];
  if (filter === VENUE_FILTER.music) return categories.includes(MUSIC_VENUE_CATEGORY);
  if (filter === VENUE_FILTER.events) return categories.includes(EVENT_VENUE_CATEGORY);
  return categories.some((category) => PERFORMING_ARTS_CATEGORIES.some((candidate) => candidate === category));
};
