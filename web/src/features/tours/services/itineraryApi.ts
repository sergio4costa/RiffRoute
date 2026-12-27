import {
  itineraryRequestSchema, itineraryRouteResponseSchema, itineraryZoneResponseSchema, type ItineraryRequest,
} from "../business";
import { HTTP_METHOD, ITINERARY_API_PATH, ITINERARY_REQUEST_TYPE } from "@/constants";
import { readResponse, sendJson } from "./http";

const requestData = async (request: ItineraryRequest, signal?: AbortSignal): Promise<unknown> => {
  const input = itineraryRequestSchema.parse(request);
  const response = await sendJson(ITINERARY_API_PATH, HTTP_METHOD.post, input, signal);
  return readResponse(response);
};

export const getItineraryZones = async (
  items: Extract<ItineraryRequest, { type: typeof ITINERARY_REQUEST_TYPE.zones }>["items"], signal?: AbortSignal,
) => itineraryZoneResponseSchema.parse(await requestData({ type: ITINERARY_REQUEST_TYPE.zones, items }, signal));

export const getItineraryRoads = async (
  items: Extract<ItineraryRequest, { type: typeof ITINERARY_REQUEST_TYPE.routes }>["items"], signal?: AbortSignal,
) => itineraryRouteResponseSchema.parse(await requestData({ type: ITINERARY_REQUEST_TYPE.routes, items }, signal));
