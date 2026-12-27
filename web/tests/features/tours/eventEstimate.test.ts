/** @jest-environment node */
import { estimateEventCount, minimumRestDays, tourInputSchema } from "../../../src/features/tours/business";

describe("Initial event estimate", () => {
  const start = new Date(2027, 0, 1);
  it.each([[1, 1], [3, 3], [4, 3], [5, 3], [6, 4], [10, 6]])(
    "estimates %i inclusive days without creating dates", (days, expected) => {
      expect(estimateEventCount(start, new Date(2027, 0, days))).toBe(expected);
    },
  );
  it("uses changed rhythm and rejects incomplete or invalid ranges", () => {
    expect(estimateEventCount(start, new Date(2027, 0, 10), 2, 1)).toBe(7);
    expect(estimateEventCount(undefined, start)).toBeUndefined();
    expect(estimateEventCount(start, undefined)).toBeUndefined();
    expect(estimateEventCount(start, new Date(2026, 11, 31))).toBeUndefined();
    expect(estimateEventCount(start, new Date(2028, 0, 2))).toBeUndefined();
    expect(estimateEventCount(start, start, 0)).toBeUndefined();
    expect(estimateEventCount(start, start, 3, -1)).toBeUndefined();
  });
  it("enforces five consecutive events and the requested count", () => {
    const input = {
      name: "Tour", startDate: "2027-01-01", endDate: "2027-01-30",
      desiredEvents: 3, consecutiveEvents: 3, restDays: 2, venueCapacityRange: { min: 50, max: 200 },
    };
    expect(tourInputSchema.safeParse(input).success).toBe(true);
    expect(tourInputSchema.safeParse({ ...input, consecutiveEvents: 4 }).success).toBe(false);
    expect(tourInputSchema.safeParse({ ...input, desiredEvents: 20, consecutiveEvents: 5 }).success).toBe(true);
    expect(tourInputSchema.safeParse({ ...input, desiredEvents: 20, consecutiveEvents: 6 }).success).toBe(false);
    expect(minimumRestDays(4)).toBe(1);
    expect(minimumRestDays(5)).toBe(2);
  });
});
