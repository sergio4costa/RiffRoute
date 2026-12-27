import "server-only";
import {
  applyItineraryRouting, itineraryRouteResponseSchema, itineraryVenues,
  itineraryZoneResponseSchema, type TourDraft,
} from "@/features/tours/business";
import { ITINERARY_REQUEST_TYPE, MAX_CALL_BUDGET_MS } from "@/constants";
import { collectItineraryRouting } from "@/features/tours/services";
import { executeItineraryRequest, type ItineraryLocation } from "../clients";
import { LocationQuotaExceededError } from "../repositories";
import { createLogger } from "../infrastructure/logging";

export class ItineraryLookupError extends Error {}
const logger = createLogger("itinerary");

export const verifyItinerary = async (
  draft: TourDraft, location: ItineraryLocation, requestSignal: AbortSignal,
): Promise<TourDraft> => {
  if (draft.itinerary === undefined) return draft;
  const controller = new AbortController();
  const signal = AbortSignal.any([requestSignal, controller.signal, AbortSignal.timeout(MAX_CALL_BUDGET_MS)]);
  const venues = itineraryVenues(draft.itinerary, draft.candidates ?? []);
  let routing;
  try {
    routing = await collectItineraryRouting(venues, {
      zones: async (items) => itineraryZoneResponseSchema.parse(
        await executeItineraryRequest({ type: ITINERARY_REQUEST_TYPE.zones, items }, location, signal),
      ),
      roads: async (items) => itineraryRouteResponseSchema.parse(
        await executeItineraryRequest({ type: ITINERARY_REQUEST_TYPE.routes, items }, location, signal),
      ),
    }, signal);
  } catch (error) {
    if (error instanceof LocationQuotaExceededError) throw error;
    logger.error("verify", error);
    throw new ItineraryLookupError("Unable to verify routes and local time zones. Please retry.");
  } finally {
    controller.abort();
  }
  return { ...draft, itinerary: applyItineraryRouting(draft.itinerary, draft.candidates ?? [], routing) };
};
