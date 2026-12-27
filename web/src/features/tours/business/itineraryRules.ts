import type { TourInput } from "./tourPlan";

export const proposeItineraryRules = (input: TourInput, eventCount: number) => {
  const consecutiveEvents = Math.min(input.consecutiveEvents, eventCount);
  const changes: string[] = [];
  if (input.consecutiveEvents !== consecutiveEvents) changes.push(`maximum consecutive events: ${consecutiveEvents}`);
  return { input: { ...input, desiredEvents: eventCount, consecutiveEvents }, changes };
};
