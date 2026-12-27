import { CalculateRoutesCommand } from "@aws-sdk/client-geo-routes";
import { z } from "zod";
import type { ApiTransport } from "../infrastructure/http";
import {
  CLIENT_AUTOMATIC_RETRIES, CLIENT_OPERATION, LOCATION_LEG_GEOMETRY_FORMAT, LOCATION_TRAVEL_MODES,
  MAX_LATITUDE, MAX_LONGITUDE, MIN_LATITUDE, MIN_LINESTRING_POSITIONS, MIN_LONGITUDE,
} from "@/constants";

const positionSchema = z.tuple([
  z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE), z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
]);
const requestSchema = z.strictObject({
  origin: positionSchema,
  destination: positionSchema,
  travelMode: z.enum(LOCATION_TRAVEL_MODES),
});
const responseSchema = z.object({
  Routes: z.array(z.object({
    Summary: z.object({
      Distance: z.number().nonnegative(), Duration: z.number().nonnegative(),
    }),
    Legs: z.array(z.object({
      Geometry: z.object({ LineString: z.array(positionSchema).min(MIN_LINESTRING_POSITIONS) }),
    })).min(1),
  })),
});

export type LocationRequester = (
  command: CalculateRoutesCommand, options: { abortSignal?: AbortSignal },
) => Promise<unknown>;

export class AmazonLocationClient {
  private readonly transport: ApiTransport;
  private readonly request: LocationRequester;

  constructor(transport: ApiTransport, request: LocationRequester) {
    this.transport = transport;
    this.request = request;
  }

  readonly calculateRoutes = (input: unknown, signal?: AbortSignal) => {
    const parameters = requestSchema.parse(input);
    const command = new CalculateRoutesCommand({
      Origin: parameters.origin,
      Destination: parameters.destination,
      TravelMode: parameters.travelMode,
      LegGeometryFormat: LOCATION_LEG_GEOMETRY_FORMAT,
    });
    return this.transport.call(CLIENT_OPERATION.location, async (requestSignal) => {
      const response = responseSchema.parse(await this.request(
        command, { abortSignal: requestSignal },
      ));
      return response.Routes.map(({ Summary, Legs }) => ({
        distanceMeters: Summary.Distance,
        durationSeconds: Summary.Duration,
        legs: Legs.map(({ Geometry }) => Geometry.LineString),
      }));
    }, signal, CLIENT_AUTOMATIC_RETRIES.location);
  };
}
