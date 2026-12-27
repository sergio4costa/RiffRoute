import { z } from "zod";
import {
  DEGREES_PER_HALF_CIRCLE, EARTH_RADIUS_KILOMETERS, ESTIMATED_FLIGHT_KILOMETERS_PER_HOUR, HALVES_PER_WHOLE,
  DAY_MS, ISO_DATE_LENGTH, ITINERARY_LOCALE, ITINERARY_TIMEZONE_COMPONENTS, ITINERARY_TRAVEL_MODE, ITINERARY_TRAVEL_MODES,
  MAX_EVENT_DURATION_MINUTES, MAX_FLIGHT_OVERHEAD_MINUTES, MAX_LOCATION_ID_LENGTH, MAX_TOUR_DAYS,
  MILLISECONDS_PER_SECOND, MIN_EVENT_DURATION_MINUTES, MINUTES_PER_HOUR, SECONDS_PER_MINUTE, TOUR_AREA_TYPE, UTC_DATE_MIDNIGHT,
} from "@/constants";
import type { TourInput } from "./tourPlan";
import type { VenueCandidate } from "./tourRecord";

export const timeZoneSchema = z.string().min(1).max(MAX_LOCATION_ID_LENGTH).refine((value) => {
  try { new Intl.DateTimeFormat(ITINERARY_LOCALE, { timeZone: value }); return true; }
  catch { return false; }
}, "Invalid time zone.");

export const itineraryEventSchema = z.strictObject({
  id: z.uuid(),
  candidateId: z.string().min(1),
  startsAt: z.iso.datetime(),
  timeZone: timeZoneSchema,
  durationMinutes: z.number().int().min(MIN_EVENT_DURATION_MINUTES).max(MAX_EVENT_DURATION_MINUTES),
  booked: z.boolean(),
});

export const itineraryLegSchema = z.strictObject({
  fromEventId: z.uuid(),
  toEventId: z.uuid(),
  roadDurationSeconds: z.number().nonnegative().nullable(),
  roadDistanceMeters: z.number().nonnegative().nullable(),
  mode: z.enum(ITINERARY_TRAVEL_MODES),
});

export const itinerarySchema = z.strictObject({
  events: z.array(itineraryEventSchema).min(1).max(MAX_TOUR_DAYS),
  legs: z.array(itineraryLegSchema).max(MAX_TOUR_DAYS - 1),
  flightOverheadMinutes: z.number().int().nonnegative().max(MAX_FLIGHT_OVERHEAD_MINUTES),
});

export type Itinerary = z.infer<typeof itinerarySchema>;
export type ItineraryEvent = z.infer<typeof itineraryEventSchema>;
export type ItineraryLeg = z.infer<typeof itineraryLegSchema>;

export const recommendedTravelMode = (roadSeconds: number | null, airSeconds: number): ItineraryLeg["mode"] =>
  roadSeconds === null || airSeconds < roadSeconds ? ITINERARY_TRAVEL_MODE.air : ITINERARY_TRAVEL_MODE.road;

export const localDateTimeInput = (event: Pick<ItineraryEvent, "startsAt" | "timeZone">): string => {
  const parts = new Intl.DateTimeFormat(ITINERARY_LOCALE, {
    ...ITINERARY_TIMEZONE_COMPONENTS, timeZone: event.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(event.startsAt));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
};

export const localEventDate = (event: Pick<ItineraryEvent, "startsAt" | "timeZone">): string =>
  localDateTimeInput(event).slice(0, ISO_DATE_LENGTH);

export const addItineraryDays = (date: string, days: number): string =>
  new Date(Date.parse(date + UTC_DATE_MIDNIGHT) + days * DAY_MS).toISOString().slice(0, ISO_DATE_LENGTH);

export const directDistanceKilometers = (origin: VenueCandidate, destination: VenueCandidate): number => {
  const radians = (degrees: number) => degrees * Math.PI / DEGREES_PER_HALF_CIRCLE;
  const latDelta = radians(destination.latitude - origin.latitude);
  const lonDelta = radians(destination.longitude - origin.longitude);
  const a = Math.sin(latDelta / HALVES_PER_WHOLE) ** HALVES_PER_WHOLE + Math.cos(radians(origin.latitude))
    * Math.cos(radians(destination.latitude)) * Math.sin(lonDelta / HALVES_PER_WHOLE) ** HALVES_PER_WHOLE;
  return EARTH_RADIUS_KILOMETERS * HALVES_PER_WHOLE * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
};

export const flightDurationSeconds = (
  origin: VenueCandidate, destination: VenueCandidate, overheadMinutes: number,
): number => {
  const distance = directDistanceKilometers(origin, destination);
  if (distance === 0) return 0;
  return Math.ceil((distance / ESTIMATED_FLIGHT_KILOMETERS_PER_HOUR * MINUTES_PER_HOUR + overheadMinutes)
    * SECONDS_PER_MINUTE);
};

export const validateItinerary = (
  itinerary: Itinerary, input: TourInput, dates: readonly string[], candidates: readonly VenueCandidate[],
): void => {
  if (itinerary.events.length !== input.desiredEvents || itinerary.legs.length !== itinerary.events.length - 1) {
    throw new RangeError("The itinerary must contain the requested events and a connection between each pair.");
  }
  if (new Set(itinerary.events.map((event) => event.id)).size !== itinerary.events.length) {
    throw new RangeError("Each itinerary event must have a unique ID.");
  }
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const visited = new Set<string>();
  const points = itinerary.events.map((event, index) => {
    const candidate = byId.get(event.candidateId);
    if (candidate === undefined) throw new RangeError("Every event must reference a selected venue candidate.");
    if (localEventDate(event) !== dates[index]) throw new RangeError("Event dates must match the itinerary's local dates.");
    visited.add(candidate.cityId);
    return candidate;
  });
  if (input.area?.type !== TOUR_AREA_TYPE.cities || input.area.locations.some((city) => !visited.has(city.id))) {
    throw new RangeError("The itinerary must include at least one event in each selected city.");
  }
  for (const [index, leg] of itinerary.legs.entries()) {
    const origin = itinerary.events[index];
    const destination = itinerary.events[index + 1];
    if (leg.fromEventId !== origin.id || leg.toEventId !== destination.id) {
      throw new RangeError("Itinerary connections must match the event order.");
    }
    if ((leg.roadDurationSeconds === null) !== (leg.roadDistanceMeters === null)) {
      throw new RangeError("The selected road route is unavailable.");
    }
    const travelSeconds = leg.mode === ITINERARY_TRAVEL_MODE.road ? leg.roadDurationSeconds
      : flightDurationSeconds(points[index], points[index + 1], itinerary.flightOverheadMinutes);
    if (travelSeconds === null) throw new RangeError("The selected road route is unavailable.");
    const availableSeconds = (Date.parse(destination.startsAt) - Date.parse(origin.startsAt)) / MILLISECONDS_PER_SECOND
      - origin.durationMinutes * SECONDS_PER_MINUTE;
    if (availableSeconds < travelSeconds) throw new RangeError("Not enough time between events for the selected travel.");
  }
};
