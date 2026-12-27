import "server-only";
import { GeoPlacesClient, ReverseGeocodeCommand } from "@aws-sdk/client-geo-places";
import { GeoRoutesClient } from "@aws-sdk/client-geo-routes";
import { z } from "zod";
import { timeZoneSchema, type ItineraryRequest } from "@/features/tours/business";
import {
  CLIENTS_REGION, EXTERNAL_PROVIDER, ITINERARY_LOCATION_OPERATION, ITINERARY_PLACE_FEATURE,
  ITINERARY_PLACE_INTENDED_USE, ITINERARY_REQUEST_TYPE, ITINERARY_TRANSPORT_CONFIGURATION, SDK_SINGLE_ATTEMPT,
} from "@/constants";
import { ApiTransport } from "../infrastructure/http";
import { createLogger } from "../infrastructure/logging";
import { AmazonLocationClient } from "./AmazonLocationClient";

const zoneResponseSchema = z.object({
  ResultItems: z.array(z.object({ TimeZone: z.object({ Name: timeZoneSchema }) })).min(1),
});
const logger = createLogger("location");

export interface ItineraryLocation {
  readonly timeZone: (position: [number, number], signal: AbortSignal) => Promise<string>;
  readonly road: (
    origin: [number, number], destination: [number, number], signal: AbortSignal,
  ) => ReturnType<AmazonLocationClient["calculateRoutes"]>;
}

export const createItineraryLocationClient = (
  reserve: (signal?: AbortSignal) => Promise<void>,
): ItineraryLocation => {
  const places = new GeoPlacesClient({ region: CLIENTS_REGION, maxAttempts: SDK_SINGLE_ATTEMPT });
  const routes = new GeoRoutesClient({ region: CLIENTS_REGION, maxAttempts: SDK_SINGLE_ATTEMPT });
  const diagnostics = ({ operation, errorType }: { operation: string; errorType: string }) => {
    logger.error(operation, errorType);
  };
  const transport = new ApiTransport(EXTERNAL_PROVIDER.location, ITINERARY_TRANSPORT_CONFIGURATION, diagnostics);
  const routeClient = new AmazonLocationClient(transport, async (command, options) => {
    await reserve(options.abortSignal);
    options.abortSignal?.throwIfAborted();
    return routes.send(command, options);
  });
  return {
    timeZone: async (position, signal) => {
      const response = await transport.call(ITINERARY_LOCATION_OPERATION, async (requestSignal) => {
        await reserve(requestSignal);
        requestSignal?.throwIfAborted();
        return places.send(new ReverseGeocodeCommand({
          QueryPosition: position, AdditionalFeatures: [ITINERARY_PLACE_FEATURE],
          IntendedUse: ITINERARY_PLACE_INTENDED_USE,
        }), { abortSignal: requestSignal });
      }, signal, true);
      return zoneResponseSchema.parse(response).ResultItems[0].TimeZone.Name;
    },
    road: (origin, destination, signal) => routeClient.calculateRoutes({ origin, destination, travelMode: "Car" }, signal),
  };
};

export const executeItineraryRequest = async (
  input: ItineraryRequest, location: ItineraryLocation, signal: AbortSignal,
) => {
  if (input.type === ITINERARY_REQUEST_TYPE.zones) {
    return { items: await Promise.all(input.items.map(async ({ id, position }) =>
      ({ id, timeZone: await location.timeZone(position, signal) }))) };
  }
  return { items: await Promise.all(input.items.map(async ({ id, origin, destination }) =>
    ({ id, road: (await location.road(origin, destination, signal))[0] ?? null }))) };
};

