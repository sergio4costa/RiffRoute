export const MAX_TOUR_DAYS = 366;
export const MAX_TOUR_NAME_LENGTH = 120;
export const MAX_PLACE_NAME_LENGTH = 100;
export const MAX_LOCATION_ID_LENGTH = 100;
export const MAX_TOUR_CITIES = 100;
export const MIN_VENUE_CAPACITY = 1;
export const MAX_VENUE_CAPACITY = 1_000_000;
export const DEFAULT_MIN_CAPACITY = 50;
export const DEFAULT_MAX_CAPACITY = 200;
export const MIN_CAPACITY_SLIDER_LIMIT = 1_000;
export const MIN_CONSECUTIVE_EVENTS = 1;
export const MAX_CONSECUTIVE_EVENTS = 5;
export const INITIAL_ESTIMATE_CONSECUTIVE_EVENTS = 3;
export const INITIAL_ESTIMATE_REST_DAYS = 2;
export const MIN_EVENT_COUNT = 1;
export const LONG_RUN_THRESHOLD = 5;
export const SHORT_RUN_REST_DAYS = 1;
export const LONG_RUN_REST_DAYS = 2;
export const NEW_TOUR_VERSION = 0;
export const TOURS_QUERY_KEY = ["tours"] as const;
export const SHARED_TOUR_SCOPE = "shared-demo";
export const TOURS_PAGE_SIZE = 20;
export const NEW_TOUR_EDITOR_STATE = "new";
export const TOUR_AREA_TYPE = { country: "country", state: "state", cities: "cities" } as const;
export const TOUR_FORM_FIELD = {
  name: "name",
  minimumCapacity: "venueCapacityMin",
  maximumCapacity: "venueCapacityMax",
  desiredEvents: "desiredEvents",
  consecutiveEvents: "consecutiveEvents",
  restDays: "restDays",
} as const;
