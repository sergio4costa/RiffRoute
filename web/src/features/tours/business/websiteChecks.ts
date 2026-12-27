import { z } from "zod";
import { MAX_LOCATION_ID_LENGTH, US_REGION_PATTERN } from "@/constants";

export const websiteRequestSchema = z.strictObject({
  region: z.string().regex(US_REGION_PATTERN),
  venueId: z.string().min(1).max(MAX_LOCATION_ID_LENGTH),
});
export const websiteResponseSchema = z.strictObject({
  websites: z.array(z.url()),
  unavailable: z.number().int().nonnegative(),
});
export const websiteChecksSchema = websiteResponseSchema.extend({
  timedOut: z.number().int().nonnegative(),
}).refine(({ unavailable, timedOut }) => timedOut <= unavailable);
export type WebsiteChecks = z.infer<typeof websiteChecksSchema>;
