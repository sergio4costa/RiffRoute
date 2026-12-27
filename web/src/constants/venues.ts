import { OVERTURE_PUBLIC_PATH, OVERTURE_RELEASE } from "./overture.ts";

export const VENUE_RELEASE = OVERTURE_RELEASE;
export const VENUE_PAGE_SIZE = 12;
export const VENUE_CATALOG_PATH = `${OVERTURE_PUBLIC_PATH}/venues/${VENUE_RELEASE}`;
export const MUSIC_VENUE_CATEGORY = "music_venue";
export const EVENT_VENUE_CATEGORY = "event_venue";
export const PERFORMING_ARTS_VENUE_CATEGORY = "performing_arts_venue";
export const THEATRE_VENUE_CATEGORY = "theatre_venue";
export const AMPHITHEATER_CATEGORY = "amphitheater";
export const PERFORMING_ARTS_CATEGORIES = [
  PERFORMING_ARTS_VENUE_CATEGORY, THEATRE_VENUE_CATEGORY, AMPHITHEATER_CATEGORY,
] as const;
export const UNCLASSIFIED_VENUE_CATEGORY_LABEL = "Unclassified";
export const VENUE_CATEGORY_LABELS: ReadonlyMap<string, string> = new Map([
  [MUSIC_VENUE_CATEGORY, "Music Venue"],
  [EVENT_VENUE_CATEGORY, "Event Venue"],
  [PERFORMING_ARTS_VENUE_CATEGORY, "Performing Arts Venue"],
  [THEATRE_VENUE_CATEGORY, "Theatre Venue"],
  [AMPHITHEATER_CATEGORY, "Amphitheater"],
  ["arts_and_entertainment", "Arts & Entertainment"],
]);
export const VENUE_CATEGORIES = [
  MUSIC_VENUE_CATEGORY, ...PERFORMING_ARTS_CATEGORIES, EVENT_VENUE_CATEGORY,
] as const;
export const VENUE_FILTER = { all: "all", music: "music", performingArts: "performing-arts", events: "events" } as const;
export const VENUE_CATEGORY_OPTIONS = [
  { value: VENUE_FILTER.all, label: "All venue categories" },
  { value: VENUE_FILTER.music, label: "Music venues" },
  { value: VENUE_FILTER.performingArts, label: "Theatre & performing arts" },
  { value: VENUE_FILTER.events, label: "Event venues" },
] as const;
export type VenueCategoryFilter = (typeof VENUE_CATEGORY_OPTIONS)[number]["value"];
export const DEFAULT_VENUE_CATEGORY: VenueCategoryFilter = VENUE_FILTER.music;
export const PERMANENTLY_CLOSED_STATUS = "permanently_closed";
export const EXCLUDED_VENUE_CONFIDENCE = 0;
export const SAFE_VENUE_LINK_PROTOCOL_PATTERN = /^https?$/;
