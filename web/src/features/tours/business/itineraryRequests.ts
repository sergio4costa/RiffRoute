import { z } from "zod";
import { timeZoneSchema } from "./itinerary";
import {
  ITINERARY_BATCH_SIZE, ITINERARY_REQUEST_TYPE, MAX_LATITUDE, MAX_LOCATION_ID_LENGTH, MAX_LONGITUDE,
  MIN_LATITUDE, MIN_LINESTRING_POSITIONS, MIN_LONGITUDE,
} from "@/constants";

export const itineraryPositionSchema = z.tuple([
  z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE), z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
]);
const id = z.string().min(1).max(MAX_LOCATION_ID_LENGTH);
const zoneItem = z.strictObject({ id, position: itineraryPositionSchema });
const routeItem = z.strictObject({ id, origin: itineraryPositionSchema, destination: itineraryPositionSchema });
export const itineraryRequestSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal(ITINERARY_REQUEST_TYPE.zones), items: z.array(zoneItem).min(1).max(ITINERARY_BATCH_SIZE) }),
  z.strictObject({ type: z.literal(ITINERARY_REQUEST_TYPE.routes), items: z.array(routeItem).min(1).max(ITINERARY_BATCH_SIZE) }),
]);
export const itineraryZoneResponseSchema = z.strictObject({
  items: z.array(z.strictObject({ id, timeZone: timeZoneSchema })),
});
export const itineraryRoadSchema = z.strictObject({
  distanceMeters: z.number().nonnegative(),
  durationSeconds: z.number().nonnegative(),
  legs: z.array(z.array(itineraryPositionSchema).min(MIN_LINESTRING_POSITIONS)).min(1),
});
export const itineraryRouteResponseSchema = z.strictObject({
  items: z.array(z.strictObject({ id, road: itineraryRoadSchema.nullable() })),
});
export type ItineraryRequest = z.infer<typeof itineraryRequestSchema>;
export type ItineraryRoad = z.infer<typeof itineraryRoadSchema>;
export interface ItineraryRouting {
  readonly zones: ReadonlyMap<string, string>;
  readonly roads: ReadonlyMap<string, ItineraryRoad | null>;
}
