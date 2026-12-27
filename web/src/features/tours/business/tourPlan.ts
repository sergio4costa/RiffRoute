import { z } from "zod";
import {
  LONG_RUN_REST_DAYS, LONG_RUN_THRESHOLD, MAX_CONSECUTIVE_EVENTS, MAX_LATITUDE, MAX_LOCATION_ID_LENGTH,
  MAX_LONGITUDE, MAX_PLACE_NAME_LENGTH, MAX_TOUR_CITIES, MAX_TOUR_DAYS, MAX_TOUR_NAME_LENGTH,
  MAX_VENUE_CAPACITY, MIN_CONSECUTIVE_EVENTS, MIN_LATITUDE, MIN_LONGITUDE, MIN_VENUE_CAPACITY,
  SHORT_RUN_REST_DAYS, TOUR_AREA_TYPE, US_COUNTRY_NAME, US_REGION_PATTERN,
} from "@/constants";
const dateSchema = z.iso.date();
const restDaysSchema = z.number().int().nonnegative().max(MAX_TOUR_DAYS);
const placeNameSchema = z.string().trim().min(1).max(MAX_PLACE_NAME_LENGTH);
const capacityRangeSchema = z.strictObject({
  min: z.number().int().min(MIN_VENUE_CAPACITY).max(MAX_VENUE_CAPACITY),
  max: z.number().int().min(MIN_VENUE_CAPACITY).max(MAX_VENUE_CAPACITY),
}).refine((range) => range.min <= range.max, { error: "Minimum capacity cannot exceed maximum capacity." });
const selectedLocationSchema = z.strictObject({
  id: z.string().min(1).max(MAX_LOCATION_ID_LENGTH),
  label: z.string().trim().min(1).max(MAX_PLACE_NAME_LENGTH),
  region: z.string().regex(US_REGION_PATTERN),
  longitude: z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE),
  latitude: z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
});
const areaSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal(TOUR_AREA_TYPE.country), country: z.literal(US_COUNTRY_NAME) }),
  z.strictObject({
    type: z.literal(TOUR_AREA_TYPE.state), country: z.literal(US_COUNTRY_NAME), state: placeNameSchema,
  }),
  z.strictObject({
    type: z.literal(TOUR_AREA_TYPE.cities),
    cities: z.array(placeNameSchema).min(1).max(MAX_TOUR_CITIES),
    locations: z.array(selectedLocationSchema).min(1).max(MAX_TOUR_CITIES),
  }).refine((area) => area.cities.length === area.locations.length
    && area.cities.every((city, index) => city === area.locations[index].label)
    && new Set(area.locations.map((location) => location.id)).size === area.locations.length,
  { error: "Each selected city must have one matching location." }),
]);

export const tourInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(MAX_TOUR_NAME_LENGTH),
  startDate: dateSchema,
  endDate: dateSchema,
  area: areaSchema.optional(),
  venueCapacityRange: capacityRangeSchema,
  desiredEvents: z.number().int().positive().max(MAX_TOUR_DAYS),
  consecutiveEvents: z.number().int().min(MIN_CONSECUTIVE_EVENTS).max(MAX_CONSECUTIVE_EVENTS),
  restDays: restDaysSchema,
}).refine((input) => input.consecutiveEvents <= input.desiredEvents, {
  error: "Consecutive events cannot exceed the number of events.",
});

export type TourInput = z.infer<typeof tourInputSchema>;
export const minimumRestDays = (consecutiveEvents: number): number =>
  consecutiveEvents >= LONG_RUN_THRESHOLD ? LONG_RUN_REST_DAYS : SHORT_RUN_REST_DAYS;
