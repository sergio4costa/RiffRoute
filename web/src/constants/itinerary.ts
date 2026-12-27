export const ITINERARY_TRAVEL_MODE = { road: "road", air: "air" } as const;
export const ITINERARY_TRAVEL_MODES = [ITINERARY_TRAVEL_MODE.road, ITINERARY_TRAVEL_MODE.air] as const;
export const DEFAULT_EVENT_DURATION_MINUTES = 120;
export const DEFAULT_FLIGHT_OVERHEAD_MINUTES = 120;
export const DEFAULT_EVENT_LOCAL_HOUR = 20;
export const MIN_EVENT_DURATION_MINUTES = 1;
export const MAX_EVENT_DURATION_MINUTES = 1_440;
export const MAX_FLIGHT_OVERHEAD_MINUTES = 1_440;
export const MINUTES_PER_HOUR = 60;
export const SECONDS_PER_MINUTE = 60;
export const METERS_PER_KILOMETER = 1_000;
export const EARTH_RADIUS_KILOMETERS = 6_371;
export const DEGREES_PER_HALF_CIRCLE = 180;
export const HALVES_PER_WHOLE = 2;
export const MILLISECONDS_PER_SECOND = 1_000;
export const ISO_DATE_LENGTH = 10;
export const ISO_DATETIME_MINUTE_LENGTH = 16;
export const ESTIMATED_FLIGHT_KILOMETERS_PER_HOUR = 800;
export const ITINERARY_LOCALE = "en-CA";
export const ITINERARY_TIMEZONE_COMPONENTS = { year: "numeric", month: "2-digit", day: "2-digit" } as const;
export { ITINERARY_API_PATH } from "../../../shared/constants.ts";
export const ITINERARY_BATCH_SIZE = 5;
export const ITINERARY_QUERY_KEY = "itinerary-routes";
export const ITINERARY_DRAG_TYPE = "text/plain";
export const ITINERARY_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const ITINERARY_ROUTE_STALE_TIME_MS = 300_000;
export const ITINERARY_PLACE_FEATURE = "TimeZone";
export const ITINERARY_PLACE_INTENDED_USE = "Storage";
export const ITINERARY_REQUEST_TYPE = { zones: "zones", routes: "routes" } as const;
export const ITINERARY_LOCATION_OPERATION = "reverseGeocodeTimeZone";
export const ITINERARY_TRANSPORT_CONFIGURATION = {
  timeout: 8_000,
  retry: { attempts: 1, delay: 100, factor: 2, maxDelay: 500, budget: 18_000, jitter: true },
  circuitBreaker: { failures: 3, cooldown: 5_000 },
} as const;
