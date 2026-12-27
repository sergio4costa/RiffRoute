import { z } from "zod";
import { MAX_CALL_BUDGET_MS } from "@/constants";

export const transportConfigurationSchema = z.strictObject({
  timeout: z.number().int().positive().max(MAX_CALL_BUDGET_MS),
  retry: z.strictObject({
    attempts: z.number().int().nonnegative(),
    delay: z.number().int().positive(),
    factor: z.number().gt(1),
    maxDelay: z.number().int().positive(),
    budget: z.number().int().positive().max(MAX_CALL_BUDGET_MS),
    jitter: z.literal(true),
  }),
  circuitBreaker: z.strictObject({
    failures: z.number().int().positive(),
    cooldown: z.number().int().positive().max(MAX_CALL_BUDGET_MS),
  }),
}).refine(
  ({ timeout, retry }) => retry.maxDelay >= retry.delay
    && retry.budget >= timeout && retry.maxDelay <= retry.budget,
  { message: "Retry delays and attempt timeout must fit within the total call budget." },
);

export type TransportConfiguration = z.infer<typeof transportConfigurationSchema>;
