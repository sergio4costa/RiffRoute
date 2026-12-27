import "server-only";
import { ZodError } from "zod";
import { itineraryRequestSchema } from "@/features/tours/business";
import { CACHE_CONTROL_HEADER, CACHE_NO_STORE, HTTP_STATUS } from "@/constants";
import { executeItineraryRequest, type ItineraryLocation } from "../clients";
import { itineraryLocation } from "./location";
import { BadRequestError, readJsonBody, UnsupportedMediaTypeError } from "./requestBody";
import { LocationQuotaExceededError } from "../repositories";
import { createLogger, withLogContext } from "../infrastructure/logging";

const logger = createLogger("itinerary");

export const createItineraryHandler = (location: ItineraryLocation) => (request: Request): Promise<Response> => withLogContext(async () => {
  let input;
  try {
    const raw = await readJsonBody(request);
    input = itineraryRequestSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (error instanceof BadRequestError || error instanceof SyntaxError || error instanceof ZodError) {
      return Response.json({ error: "Invalid itinerary request." }, { status: HTTP_STATUS.badRequest });
    }
    if (error instanceof UnsupportedMediaTypeError) {
      return Response.json({ error: "Content-Type must be application/json." }, { status: HTTP_STATUS.unsupportedMediaType });
    }
    throw error;
  }
  try {
    const response = await executeItineraryRequest(input, location, request.signal);
    return Response.json(response, { headers: { [CACHE_CONTROL_HEADER]: CACHE_NO_STORE } });
  } catch (error) {
    if (error instanceof LocationQuotaExceededError) {
      return Response.json({ error: error.message }, { status: HTTP_STATUS.tooManyRequests });
    }
    logger.error("lookup", error);
    return Response.json({ error: "Unable to calculate routes or local time zones. Please retry." },
      { status: HTTP_STATUS.badGateway });
  }
});

export const calculateItineraryData = createItineraryHandler(itineraryLocation);
