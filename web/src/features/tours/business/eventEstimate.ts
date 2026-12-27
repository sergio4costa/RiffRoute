import { differenceInCalendarDays } from "date-fns";
import { INITIAL_ESTIMATE_CONSECUTIVE_EVENTS, INITIAL_ESTIMATE_REST_DAYS, MAX_TOUR_DAYS } from "@/constants";

export const estimateEventCount = (
  from: Date | undefined,
  to: Date | undefined,
  consecutive = INITIAL_ESTIMATE_CONSECUTIVE_EVENTS,
  rest = INITIAL_ESTIMATE_REST_DAYS,
): number | undefined => {
  if (from === undefined || to === undefined) return undefined;
  const days = differenceInCalendarDays(to, from) + 1;
  if (days < 1 || days > MAX_TOUR_DAYS || !Number.isInteger(consecutive) || consecutive < 1
    || !Number.isInteger(rest) || rest < 0) return undefined;
  return maximumEventsForDays(days, consecutive, rest);
};

export const maximumEventsForDays = (days: number, consecutive: number, rest: number): number => {
  const cycle = consecutive + rest;
  return Math.floor(days / cycle) * consecutive + Math.min(days % cycle, consecutive);
};
