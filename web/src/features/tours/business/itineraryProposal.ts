import { TZDate } from "@date-fns/tz";
import {
  DAY_MS, DEFAULT_EVENT_DURATION_MINUTES, DEFAULT_EVENT_LOCAL_HOUR, DEFAULT_FLIGHT_OVERHEAD_MINUTES,
  ITINERARY_TRAVEL_MODE, MILLISECONDS_PER_SECOND, SECONDS_PER_MINUTE, TOUR_AREA_TYPE, UTC_DATE_MIDNIGHT,
} from "@/constants";
import { addItineraryDays, directDistanceKilometers, flightDurationSeconds, localEventDate, recommendedTravelMode, type Itinerary, type ItineraryEvent } from "./itinerary";
import type { ItineraryRoad } from "./itineraryRequests";
import { parseTourDraft, type TourRecord, type VenueCandidate } from "./tourRecord";

export const candidatePairKey = (origin: VenueCandidate, destination: VenueCandidate): string =>
  JSON.stringify([origin.id, destination.id]);

export const chooseItineraryVenues = (tour: TourRecord): VenueCandidate[] => {
  const input = tour.input;
  if (input.area?.type !== TOUR_AREA_TYPE.cities) {
    throw new RangeError("Choose and resolve at least one city before planning.");
  }
  const groups = input.area.locations.map((city) => ({
    city, venues: (tour.candidates ?? []).filter((candidate) => candidate.cityId === city.id),
  }));
  if (groups.some((group) => group.venues.length === 0)) throw new RangeError("Select at least one venue candidate in each city.");
  if (input.desiredEvents < groups.length) throw new RangeError("The number of events must be at least the number of selected cities.");
  const ordered = [groups[0]];
  const remaining = groups.slice(1);
  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1].venues[0];
    let nearest = 0;
    for (let index = 1; index < remaining.length; index += 1) {
      if (directDistanceKilometers(last, remaining[index].venues[0])
        < directDistanceKilometers(last, remaining[nearest].venues[0])) nearest = index;
    }
    ordered.push(remaining.splice(nearest, 1)[0]);
  }
  const base = Math.floor(input.desiredEvents / ordered.length);
  const extra = input.desiredEvents % ordered.length;
  return ordered.flatMap((group, cityIndex) =>
    [...Array.from({ length: base + (cityIndex < extra ? 1 : 0) }).keys()]
      .map((index) => group.venues[index % group.venues.length]));
};

export const eventStartInZone = (date: string, time: string, timeZone: string): string => {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const zoned = new TZDate(year, month - 1, day, hour, minute, timeZone);
  const result = new Date(zoned.getTime()).toISOString();
  if (localEventDate({ startsAt: result, timeZone }) !== date) {
    throw new RangeError("The chosen local date is invalid in this time zone.");
  }
  return result;
};

export const proposeItinerary = (
  tour: TourRecord, venues: readonly VenueCandidate[], zones: ReadonlyMap<string, string>,
  roads: ReadonlyMap<string, ItineraryRoad | null>, createId: () => string,
): Itinerary => {
  const input = tour.input;
  const savedDates = tour.dates.length > 0 ? parseTourDraft({ input, dates: tour.dates }).dates : undefined;
  if (savedDates !== undefined && savedDates.length !== venues.length) {
    throw new RangeError("The saved dates do not match the selected events.");
  }
  const restDays = input.restDays;
  const events: ItineraryEvent[] = [];
  const legs: Itinerary["legs"] = [];
  let date = input.startDate;
  let streak = 0;
  for (const [index, venue] of venues.entries()) {
    const zone = zones.get(venue.id);
    if (zone === undefined) throw new RangeError(`A local time zone is unavailable for ${venue.name}.`);
    const previous = events[index - 1];
    if (savedDates !== undefined) date = savedDates[index];
    else if (previous !== undefined) date = addItineraryDays(date, streak >= input.consecutiveEvents ? restDays + 1 : 1);
    const road = index === 0 ? undefined : roads.get(candidatePairKey(venues[index - 1], venue));
    if (index > 0 && road === undefined) throw new RangeError("A travel connection has not been calculated.");
    const flight = index === 0 ? 0 : flightDurationSeconds(venues[index - 1], venue, DEFAULT_FLIGHT_OVERHEAD_MINUTES);
    const mode = road === undefined ? ITINERARY_TRAVEL_MODE.road : recommendedTravelMode(road?.durationSeconds ?? null, flight);
    const travelSeconds = mode === ITINERARY_TRAVEL_MODE.air ? flight : road?.durationSeconds ?? 0;
    let startsAt = eventStartInZone(date, `${DEFAULT_EVENT_LOCAL_HOUR}:00`, zone);
    if (previous !== undefined && Date.parse(startsAt) - Date.parse(previous.startsAt)
      < (previous.durationMinutes * SECONDS_PER_MINUTE + travelSeconds) * MILLISECONDS_PER_SECOND) {
      if (savedDates !== undefined) {
        throw new RangeError("The saved event dates do not allow enough time for travel.");
      }
      date = addItineraryDays(date, Math.max(1, restDays));
      startsAt = eventStartInZone(date, `${DEFAULT_EVENT_LOCAL_HOUR}:00`, zone);
      while (Date.parse(startsAt) - Date.parse(previous.startsAt)
        < (previous.durationMinutes * SECONDS_PER_MINUTE + travelSeconds) * MILLISECONDS_PER_SECOND) {
        if (date > input.endDate) throw new RangeError("The events and travel do not fit within the selected date range.");
        date = addItineraryDays(date, 1);
        startsAt = eventStartInZone(date, `${DEFAULT_EVENT_LOCAL_HOUR}:00`, zone);
      }
    }
    if (date > input.endDate) throw new RangeError("The events and travel do not fit within the selected date range.");
    const gap = previous === undefined ? 0 : Math.round((Date.parse(date + UTC_DATE_MIDNIGHT)
      - Date.parse(localEventDate(previous) + UTC_DATE_MIDNIGHT)) / DAY_MS);
    streak = gap === 1 ? streak + 1 : 1;
    const event = { id: createId(), candidateId: venue.id, startsAt, timeZone: zone, durationMinutes: DEFAULT_EVENT_DURATION_MINUTES, booked: false };
    events.push(event);
    if (previous !== undefined && road !== undefined) {
      legs.push({
        fromEventId: previous.id, toEventId: event.id, roadDurationSeconds: road?.durationSeconds ?? null,
        roadDistanceMeters: road?.distanceMeters ?? null, mode,
      });
    }
  }
  return { events, legs, flightOverheadMinutes: DEFAULT_FLIGHT_OVERHEAD_MINUTES };
};

