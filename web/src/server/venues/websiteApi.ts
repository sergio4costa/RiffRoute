import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { venueCatalogSchema, websiteRequestSchema, type Venue } from "@/features/tours/business";
import { createVenueWebsiteClient, type WebsiteCheckStatus } from "../clients/websites";
import { createLogger, withLogContext } from "../infrastructure/logging";
import {
  CACHE_CONTROL_HEADER, CACHE_NO_STORE, HTTP_STATUS, PUBLIC_DIRECTORY, VENUE_CATALOG_PATH, WEBSITE_CHECK_STATUS,
  WEBSITE_TIMEOUT_COUNT_HEADER,
} from "@/constants";

interface WebsiteApiDependencies {
  readonly loadVenues: (region: string) => Promise<readonly Venue[]>;
  readonly check: (value: string, signal: AbortSignal) => Promise<WebsiteCheckStatus>;
}
const logger = createLogger("websites");

export const createWebsiteHandler = ({ loadVenues, check }: WebsiteApiDependencies) =>
  (request: Request): Promise<Response> => withLogContext(async () => {
    try {
      const params = new URL(request.url).searchParams;
      const input = websiteRequestSchema.safeParse(Object.fromEntries(params));
      if (!input.success) return Response.json({ error: "Invalid venue website request." }, { status: HTTP_STATUS.badRequest });
      const { region, venueId } = input.data;
      const venue = (await loadVenues(region)).find((candidate) => candidate.id === venueId);
      if (venue === undefined) return Response.json({ error: "Venue not found." }, { status: HTTP_STATUS.notFound });
      const websites = [...new Set(venue.websites ?? [])];
      const results = await Promise.all(websites.map(async (value) => ({ value, status: await check(value, request.signal) })));
      return Response.json({
        websites: results.filter(({ status }) => status === WEBSITE_CHECK_STATUS.available).map(({ value }) => value),
        unavailable: results.filter(({ status }) => status !== WEBSITE_CHECK_STATUS.available).length,
      }, { headers: {
        [CACHE_CONTROL_HEADER]: CACHE_NO_STORE,
        [WEBSITE_TIMEOUT_COUNT_HEADER]: String(results.filter(({ status }) => status === WEBSITE_CHECK_STATUS.timeout).length),
      } });
    } catch (error) {
      logger.error("verify", error);
      return Response.json({ error: "Unable to verify venue websites." }, { status: HTTP_STATUS.internalServerError });
    }
  });

export const checkVenueWebsites = createWebsiteHandler({
  loadVenues: async (region) => {
    const raw: unknown = JSON.parse(await readFile(join(process.cwd(), PUBLIC_DIRECTORY, VENUE_CATALOG_PATH, `${region}.json`), "utf8"));
    const catalog = venueCatalogSchema.parse(raw);
    if (catalog.region !== region) throw new Error("Inconsistent venue catalog region.");
    return catalog.venues;
  },
  check: createVenueWebsiteClient().check,
});
