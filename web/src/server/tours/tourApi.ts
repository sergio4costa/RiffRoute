import "server-only";
import { z, ZodError } from "zod";
import { parseTourDraft } from "@/features/tours/business";
import { getToursRepository, LocationQuotaExceededError, TourConflictError } from "@/server/repositories";
import { HTTP_STATUS, NEW_TOUR_VERSION, TOURS_CURSOR_PARAMETER } from "@/constants";
import { BadRequestError, readJsonBody, UnsupportedMediaTypeError } from "./requestBody";
import { itineraryLocation } from "./location";
import { createLogger, withLogContext } from "../infrastructure/logging";
import { ItineraryLookupError, verifyItinerary } from "./verifyItinerary";

const logger = createLogger("tours");
const idSchema = z.uuid();
const writeSchema = z.strictObject({
  id: idSchema,
  version: z.number().int().min(NEW_TOUR_VERSION),
  input: z.unknown(),
  dates: z.unknown(),
  candidates: z.unknown().optional(),
  itinerary: z.unknown().optional(),
});
const deleteQuerySchema = z.strictObject({
  id: idSchema,
  version: z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().positive()),
});

export const listTours = async (request: Request): Promise<Response> => handle(async () => {
  const cursor = parseInput(() => {
    const params = new URL(request.url).searchParams;
    const value = params.get(TOURS_CURSOR_PARAMETER);
    if (params.size > (value === null ? 0 : 1)) throw new RangeError("Invalid query parameters.");
    return value === null ? undefined : idSchema.parse(value);
  });
  return Response.json(await getToursRepository().list(cursor));
});

export const saveTour = async (request: Request): Promise<Response> => handle(async () => {
  const raw = await readJsonBody(request);
  const { id, version, draft } = parseInput(() => {
    const value: unknown = JSON.parse(raw);
    const { id, version, input, dates, candidates, itinerary } = writeSchema.parse(value);
    return { id, version, draft: parseTourDraft({
      input, dates, ...(candidates === undefined ? {} : { candidates }),
      ...(itinerary === undefined ? {} : { itinerary }),
    }) };
  });
  const verified = await verifyItinerary(draft, itineraryLocation, request.signal);
  const record = await getToursRepository().save(id, version, parseInput(() => parseTourDraft(verified)));
  return Response.json(record, { status: version === NEW_TOUR_VERSION ? HTTP_STATUS.created : HTTP_STATUS.ok });
});

export const deleteTour = async (request: Request): Promise<Response> => handle(async () => {
  const params = new URL(request.url).searchParams;
  const input = parseInput(() => {
    const values = Object.fromEntries(params);
    if (params.size !== Object.keys(values).length) throw new RangeError("Duplicate query parameters.");
    return deleteQuerySchema.parse(values);
  });
  await getToursRepository().delete(input.id, input.version);
  return Response.json({ deleted: true });
});

const handle = (operation: () => Promise<Response>): Promise<Response> => withLogContext(async () => {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof TourConflictError) return Response.json({ error: error.message }, { status: HTTP_STATUS.conflict });
    if (error instanceof LocationQuotaExceededError) return Response.json({ error: error.message }, { status: HTTP_STATUS.tooManyRequests });
    if (error instanceof ItineraryLookupError) return Response.json({ error: error.message }, { status: HTTP_STATUS.badGateway });
    if (error instanceof UnsupportedMediaTypeError) return Response.json({ error: "Content-Type must be application/json." }, { status: HTTP_STATUS.unsupportedMediaType });
    if (error instanceof BadRequestError) return Response.json({ error: error.message }, { status: HTTP_STATUS.badRequest });
    logger.error("request", error);
    return Response.json({ error: "Unable to process the tour request." }, { status: HTTP_STATUS.internalServerError });
  }
});

const parseInput = <T>(parse: () => T): T => {
  try {
    return parse();
  } catch (error) {
    if (error instanceof ZodError) throw new BadRequestError("Invalid tour data.");
    if (error instanceof RangeError || error instanceof SyntaxError) throw new BadRequestError(error.message);
    throw error;
  }
};
