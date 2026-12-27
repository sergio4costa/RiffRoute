import { ITINERARY_BATCH_SIZE, type ITINERARY_REQUEST_TYPE } from "@/constants";
import { candidatePairKey, type ItineraryRequest, type ItineraryRoad, type ItineraryRouting, type VenueCandidate } from "../business";

type ZoneItems = Extract<ItineraryRequest, { type: typeof ITINERARY_REQUEST_TYPE.zones }>["items"];
type RouteItems = Extract<ItineraryRequest, { type: typeof ITINERARY_REQUEST_TYPE.routes }>["items"];

export interface ItineraryLookup {
  readonly zones: (items: ZoneItems, signal?: AbortSignal) => Promise<{ items: { id: string; timeZone: string }[] }>;
  readonly roads: (items: RouteItems, signal?: AbortSignal) => Promise<{ items: { id: string; road: ItineraryRoad | null }[] }>;
}

export const collectItineraryRouting = async (
  venues: readonly VenueCandidate[], lookup: ItineraryLookup, signal?: AbortSignal,
): Promise<ItineraryRouting> => {
  const unique = [...new Map(venues.map((venue) => [venue.id, venue])).values()];
  const zones = new Map<string, string>();
  for (let index = 0; index < unique.length; index += ITINERARY_BATCH_SIZE) {
    const batch = unique.slice(index, index + ITINERARY_BATCH_SIZE);
    const result = await lookup.zones(batch.map((venue, offset) => ({
      id: String(index + offset), position: [venue.longitude, venue.latitude],
    })), signal);
    for (const [offset, venue] of batch.entries()) {
      const zone = result.items.find((item) => item.id === String(index + offset));
      if (zone === undefined) throw new Error(`The time zone for ${venue.name} was not returned.`);
      zones.set(venue.id, zone.timeZone);
    }
  }
  const pairs = new Map<string, { origin: VenueCandidate; destination: VenueCandidate }>();
  for (let index = 1; index < venues.length; index += 1) {
    const origin = venues[index - 1];
    const destination = venues[index];
    pairs.set(candidatePairKey(origin, destination), { origin, destination });
  }
  const roads = new Map<string, ItineraryRoad | null>();
  const remote = [...pairs].filter(([key, { origin, destination }]) => {
    if (origin.longitude !== destination.longitude || origin.latitude !== destination.latitude) return true;
    roads.set(key, {
      distanceMeters: 0, durationSeconds: 0,
      legs: [[[origin.longitude, origin.latitude], [destination.longitude, destination.latitude]]],
    });
    return false;
  });
  for (let index = 0; index < remote.length; index += ITINERARY_BATCH_SIZE) {
    const batch = remote.slice(index, index + ITINERARY_BATCH_SIZE);
    const result = await lookup.roads(batch.map(([, { origin, destination }], offset) => ({
      id: String(index + offset),
      origin: [origin.longitude, origin.latitude], destination: [destination.longitude, destination.latitude],
    })), signal);
    for (const [offset, [key]] of batch.entries()) {
      const item = result.items.find((entry) => entry.id === String(index + offset));
      if (item === undefined) throw new Error("A road route was not returned.");
      roads.set(key, item.road);
    }
  }
  return { zones, roads };
};
