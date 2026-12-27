import { z } from "zod";
import {
  DAY_MS, MAX_LATITUDE, MAX_LOCATION_ID_LENGTH, MAX_LONGITUDE, MAX_PLACE_NAME_LENGTH,
  MAX_TOUR_DAYS, MIN_LATITUDE, MIN_LONGITUDE, TOUR_AREA_TYPE, US_REGION_PATTERN, UTC_DATE_MIDNIGHT,
} from "@/constants";
import { minimumRestDays, tourInputSchema } from "./tourPlan";
import { maximumEventsForDays } from "./eventEstimate";
import { itinerarySchema, validateItinerary } from "./itinerary";

const draftSchema = z.strictObject({
  input: tourInputSchema,
  dates: z.array(z.iso.date()).max(MAX_TOUR_DAYS),
  candidates: z.array(z.strictObject({
    id: z.string().min(1),
    name: z.string().trim().min(1),
    cityId: z.string().min(1).max(MAX_LOCATION_ID_LENGTH),
    city: z.string().trim().min(1).max(MAX_PLACE_NAME_LENGTH),
    region: z.string().regex(US_REGION_PATTERN),
    longitude: z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE),
    latitude: z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
  })).optional(),
  itinerary: itinerarySchema.optional(),
});

export const tourRecordSchema = draftSchema.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
  updatedAt: z.iso.datetime(),
});

export type TourRecord = z.infer<typeof tourRecordSchema>;
export type TourDraft = z.infer<typeof draftSchema>;
export type VenueCandidate = NonNullable<TourDraft["candidates"]>[number];

export const parseTourDraft = (value: unknown): TourDraft => {
  const parsed = draftSchema.parse(value);
  const { input, dates, candidates, itinerary } = parsed;
  const start = Date.parse(input.startDate + UTC_DATE_MIDNIGHT);
  const end = Date.parse(input.endDate + UTC_DATE_MIDNIGHT);
  const days = Math.round((end - start) / DAY_MS) + 1;
  if (days < 1 || days > MAX_TOUR_DAYS) throw new RangeError(`The date range must be between 1 and ${MAX_TOUR_DAYS} days.`);
  if (candidates !== undefined && new Set(candidates.map((candidate) => candidate.id)).size !== candidates.length) {
    throw new RangeError("A venue can only be selected once.");
  }
  if (candidates?.some((candidate) => input.area?.type !== TOUR_AREA_TYPE.cities
    || !input.area.locations.some((city) => city.id === candidate.cityId && city.region === candidate.region))) {
    throw new RangeError("Each venue candidate must belong to a selected city.");
  }
  const minimumRest = minimumRestDays(input.consecutiveEvents);
  if (input.restDays < minimumRest) {
    throw new RangeError(`At least ${minimumRest} rest ${minimumRest === 1 ? "day is" : "days are"} required between runs.`);
  }
  const restDays = input.restDays;
  const maximumEvents = maximumEventsForDays(days, input.consecutiveEvents, restDays);
  if (input.desiredEvents > maximumEvents) {
    throw new RangeError("The requested events do not fit within the date range and rest rules.");
  }
  if (itinerary !== undefined && dates.length === 0) throw new RangeError("An itinerary requires event dates.");
  if (dates.length === 0) return { input, dates, ...(candidates === undefined ? {} : { candidates }) };
  if (dates.length !== input.desiredEvents) {
    throw new RangeError("The number of dates must match the requested event count.");
  }
  let previous = "";
  let streak = 0;
  for (const date of dates) {
    if (date < input.startDate || date > input.endDate || date <= previous) {
      throw new RangeError("Event dates must be unique, ordered, and within the tour range.");
    }
    const gap = previous === "" ? 0
      : (Date.parse(date + UTC_DATE_MIDNIGHT) - Date.parse(previous + UTC_DATE_MIDNIGHT)) / DAY_MS;
    if (gap > 1 && gap - 1 < restDays) {
      throw new RangeError("Event dates do not satisfy the configured rest period.");
    }
    streak = gap === 1 ? streak + 1 : 1;
    if (streak > input.consecutiveEvents) {
      throw new RangeError("Event dates exceed the consecutive event limit.");
    }
    previous = date;
  }
  if (itinerary !== undefined) validateItinerary(itinerary, input, dates, candidates ?? []);
  return {
    input, dates, ...(candidates === undefined ? {} : { candidates }),
    ...(itinerary === undefined ? {} : { itinerary }),
  };
};
