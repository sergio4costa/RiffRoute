import type { ItineraryRouting } from "./itineraryRequests";
import { flightDurationSeconds, localDateTimeInput, recommendedTravelMode, type Itinerary, type ItineraryLeg } from "./itinerary";
import { candidatePairKey } from "./itineraryProposal";
import { parseLocalDateTime } from "./itineraryDisplay";
import type { VenueCandidate } from "./tourRecord";

export const itineraryVenues = (plan: Itinerary, candidates: readonly VenueCandidate[]): VenueCandidate[] =>
  plan.events.map((event) => {
    const candidate = candidates.find((item) => item.id === event.candidateId);
    if (candidate === undefined) throw new RangeError("An event references a venue that is no longer selected.");
    return candidate;
  });

export const applyItineraryRouting = (
  plan: Itinerary, candidates: readonly VenueCandidate[], routing: ItineraryRouting,
): Itinerary => {
  const venues = itineraryVenues(plan, candidates);
  const events = plan.events.map((event) => {
    const zone = routing.zones.get(event.candidateId);
    if (zone === undefined) throw new RangeError("An event's local time zone was not returned.");
    if (zone === event.timeZone) return event;
    return { ...event, startsAt: parseLocalDateTime(localDateTimeInput(event), zone), timeZone: zone };
  });
  const legs: ItineraryLeg[] = [];
  for (let index = 1; index < events.length; index += 1) {
    const origin = events[index - 1];
    const destination = events[index];
    const road = routing.roads.get(candidatePairKey(venues[index - 1], venues[index]));
    if (road === undefined) throw new RangeError("An event connection has not been calculated.");
    const previous = plan.legs.find((leg) => leg.fromEventId === origin.id && leg.toEventId === destination.id);
    const flight = flightDurationSeconds(venues[index - 1], venues[index], plan.flightOverheadMinutes);
    const suggested = recommendedTravelMode(road?.durationSeconds ?? null, flight);
    legs.push({
      fromEventId: origin.id, toEventId: destination.id,
      roadDurationSeconds: road?.durationSeconds ?? null, roadDistanceMeters: road?.distanceMeters ?? null,
      mode: previous?.mode ?? suggested,
    });
  }
  return { ...plan, events, legs };
};
