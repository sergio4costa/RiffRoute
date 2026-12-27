import { z } from "zod";
import { websiteChecksSchema, websiteRequestSchema, websiteResponseSchema, type WebsiteChecks } from "../business";
import { CACHE_NO_STORE, VENUE_WEBSITES_API_PATH, WEBSITE_TIMEOUT_COUNT_HEADER } from "@/constants";

const timeoutCountSchema = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().nonnegative());

export const getVenueWebsites = async (region: string, venueId: string, signal: AbortSignal): Promise<WebsiteChecks> => {
  const params = new URLSearchParams(websiteRequestSchema.parse({ region, venueId }));
  const response = await fetch(`${VENUE_WEBSITES_API_PATH}?${params}`, { signal, cache: CACHE_NO_STORE });
  if (!response.ok) throw new Error("Unable to verify venue websites.");
  const body: unknown = await response.json();
  const result = websiteResponseSchema.parse(body);
  const timedOut = response.headers.get(WEBSITE_TIMEOUT_COUNT_HEADER);
  if (timedOut === null) throw new Error("The website verification response is missing its timeout count.");
  return websiteChecksSchema.parse({ ...result, timedOut: timeoutCountSchema.parse(timedOut) });
};
