import { type ItineraryRouting, type VenueCandidate } from "../business";
import { collectItineraryRouting } from "./itineraryLookup";
import { getItineraryRoads, getItineraryZones } from "./itineraryApi";

export const getItineraryRouting = (
  venues: readonly VenueCandidate[], signal?: AbortSignal,
): Promise<ItineraryRouting> => collectItineraryRouting(venues, {
  zones: getItineraryZones, roads: getItineraryRoads,
}, signal);
