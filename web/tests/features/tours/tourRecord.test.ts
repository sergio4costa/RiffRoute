/** @jest-environment node */
import { parseTourDraft, tourRecordSchema } from "../../../src/features/tours/business";

describe("Editable tour schedules", () => {
  const input = {
    name: "Tour", startDate: "2027-01-01", endDate: "2027-01-10",
    desiredEvents: 2, consecutiveEvents: 2, restDays: 2, venueCapacityRange: { min: 50, max: 200 },
  };
  const city = { id: "houston", label: "Houston, TX", region: "US-TX", longitude: -95.4, latitude: 29.7 };
  const candidate = { id: "venue", name: "Music Hall", cityId: city.id, city: city.label,
    region: city.region, longitude: -95.4, latitude: 29.7 };

  it("accepts dates edited within the range and applies input validation", () => {
    expect(parseTourDraft({ input, dates: ["2027-01-01", "2027-01-04"] }))
      .toEqual({ input, dates: ["2027-01-01", "2027-01-04"] });
  });

  it("rejects older input formats on reads and writes", () => {
    const record = {
      id: "10000000-0000-4000-8000-000000000001", version: 1,
      updatedAt: "2027-01-01T00:00:00.000Z", input, dates: [],
    };
    expect(tourRecordSchema.parse(record)).toEqual(record);
    const oldInputs = [
      { ...input, venueCapacity: 100 },
      { ...input, venueCapacityRange: undefined },
      { ...input, desiredEvents: undefined },
      { ...input, consecutiveEvents: undefined },
      { ...input, restDays: undefined },
      { ...input, area: { type: "country", country: "Canada" } },
      { ...input, area: { type: "cities", cities: [city.label] } },
      { ...input, area: { type: "cities", cities: [city.label, "Dallas"], locations: [city] } },
      { ...input, area: { type: "cities", cities: ["Dallas"], locations: [city] } },
      { ...input, area: { type: "cities", cities: [city.label, city.label], locations: [city, city] } },
    ];
    for (const oldInput of oldInputs) {
      expect(() => tourRecordSchema.parse({ ...record, input: oldInput })).toThrow();
      expect(() => parseTourDraft({ input: oldInput, dates: [] })).toThrow();
    }
  });

  it("rejects mismatched counts, duplicate, out-of-range and unordered dates", () => {
    for (const dates of [
      ["2027-01-01"], ["2027-01-01", "2027-01-01"],
      ["2026-12-31", "2027-01-04"], ["2027-01-04", "2027-01-01"],
    ]) expect(() => parseTourDraft({ input, dates })).toThrow();
  });

  it("rejects insufficient rest and runs longer than the configured maximum", () => {
    expect(() => parseTourDraft({ input, dates: ["2027-01-01", "2027-01-03"] })).toThrow("rest period");
    expect(() => parseTourDraft({
      input: { ...input, desiredEvents: 3 }, dates: ["2027-01-01", "2027-01-02", "2027-01-03"],
    })).toThrow("consecutive");
  });

  it("requires explicit rest rules and rejects excessively large user input", () => {
    expect(() => parseTourDraft({
      input: { ...input, endDate: "2027-01-04", restDays: undefined },
      dates: ["2027-01-01", "2027-01-04"],
    })).toThrow();
    expect(() => parseTourDraft({ input: { ...input, name: "a".repeat(121) }, dates: ["2027-01-01"] }))
      .toThrow();
  });

  it("accepts an undated draft and preserves candidate snapshots", () => {
    expect(parseTourDraft({ input, dates: [] })).toEqual({ input, dates: [] });
    const withCity = { ...input, area: { type: "cities", cities: [city.label], locations: [city] } };
    const draft = { input: withCity, dates: [], candidates: [candidate] };
    expect(parseTourDraft(draft)).toEqual(draft);
    expect(() => parseTourDraft({ ...draft, candidates: [candidate, candidate] })).toThrow("only be selected once");
    expect(() => parseTourDraft({ ...draft, candidates: [{ ...candidate, cityId: "other" }] })).toThrow("selected city");
  });

  it("rejects impossible undated drafts and invalid rest", () => {
    expect(() => parseTourDraft({ input: { ...input, endDate: "2026-12-31" }, dates: [] })).toThrow("date range");
    expect(() => parseTourDraft({ input: { ...input, endDate: "2027-01-02", desiredEvents: 3 }, dates: [] })).toThrow("do not fit");
    expect(() => parseTourDraft({ input: { ...input, restDays: 0 }, dates: [] })).toThrow("required");
    expect(() => parseTourDraft({ input: { ...input, desiredEvents: 5, consecutiveEvents: 5, restDays: 1 }, dates: [] }))
      .toThrow("2 rest days are required");
  });
});
