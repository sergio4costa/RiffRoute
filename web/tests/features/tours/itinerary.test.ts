/** @jest-environment node */
import {
  applyItineraryRouting, candidatePairKey, chooseItineraryVenues, directDistanceKilometers, flightDurationSeconds,
  eventStartInZone, itineraryCalendarMonths, localDateTimeInput, localEventDate, moveItineraryEventToDate,
  parseLocalDateTime, parseTourDraft, proposeItinerary,
  validateItinerary, type ItineraryRoad, type TourRecord, type VenueCandidate,
} from "@/features/tours/business";

const seattle = { id: "seattle", label: "Seattle, WA", region: "US-WA", longitude: -122.3, latitude: 47.6 };
const portland = { id: "portland", label: "Portland, OR", region: "US-OR", longitude: -122.7, latitude: 45.5 };
const hall: VenueCandidate = { id: "hall", name: "Hall", cityId: seattle.id, city: seattle.label,
  region: seattle.region, longitude: seattle.longitude, latitude: seattle.latitude };
const club: VenueCandidate = { id: "club", name: "Club", cityId: portland.id, city: portland.label,
  region: portland.region, longitude: portland.longitude, latitude: portland.latitude };
const tour: TourRecord = {
  id: "10000000-0000-4000-8000-000000000001", version: 1, updatedAt: "2027-01-01T00:00:00.000Z",
  input: {
    name: "Tour", startDate: "2027-01-01", endDate: "2027-01-10", desiredEvents: 3,
    consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 },
    area: { type: "cities", cities: [seattle.label, portland.label], locations: [seattle, portland] },
  },
  dates: [], candidates: [hall, club],
};
const road: ItineraryRoad = {
  distanceMeters: 280_000, durationSeconds: 12_000,
  legs: [[[-122.3, 47.6], [-122.7, 45.5]]],
};
const zero: ItineraryRoad = {
  distanceMeters: 0, durationSeconds: 0, legs: [[[-122.3, 47.6], [-122.3, 47.6]]],
};
const zones = new Map([[hall.id, "America/Los_Angeles"], [club.id, "America/Los_Angeles"]]);
const roads = new Map<string, ItineraryRoad | null>([
  [candidatePairKey(hall, hall), zero], [candidatePairKey(hall, club), road],
]);
let index = 0;
const createId = () => `10000000-0000-4000-8000-${String(++index).padStart(12, "0")}`;

beforeEach(() => { index = 0; });

it("proposes multiple dates at one venue and includes each selected city", () => {
  const venues = chooseItineraryVenues(tour);
  expect(venues.map((venue) => venue.id)).toEqual(["hall", "hall", "club"]);
  const plan = proposeItinerary(tour, venues, zones, roads, createId);
  const dates = plan.events.map(localEventDate);
  expect(dates).toEqual(["2027-01-01", "2027-01-02", "2027-01-04"]);
  expect(plan.events[0].startsAt).toBe("2027-01-02T04:00:00.000Z");
  expect(plan.legs.map((leg) => leg.mode)).toEqual(["road", "air"]);
  expect(parseTourDraft({ input: tour.input, dates, candidates: tour.candidates, itinerary: plan }).itinerary).toEqual(plan);
});

it("uses saved event dates and rejects conflicting saved dates or travel", () => {
  const saved = { ...tour, dates: ["2027-01-03", "2027-01-04", "2027-01-06"] };
  expect(proposeItinerary(saved, chooseItineraryVenues(saved), zones, roads, createId).events.map(localEventDate))
    .toEqual(saved.dates);
  expect(() => proposeItinerary({ ...saved, dates: saved.dates.slice(0, 2) },
    chooseItineraryVenues(saved), zones, roads, createId)).toThrow("number of dates");
  expect(() => proposeItinerary({ ...saved, dates: ["2027-01-03", "2027-01-03", "2027-01-06"] },
    chooseItineraryVenues(saved), zones, roads, createId)).toThrow("unique");
  const slowRoads = new Map(roads).set(candidatePairKey(hall, hall), { ...zero, durationSeconds: 100_000 });
  const distant = { ...hall, longitude: 30, latitude: -30 };
  const travelRoads = new Map(slowRoads).set(candidatePairKey(hall, distant), null);
  expect(() => proposeItinerary(saved, [hall, distant, club], zones, travelRoads, createId)).toThrow("saved event dates");
});

it("requires a candidate in every city and enough events to visit them", () => {
  expect(() => chooseItineraryVenues({ ...tour, candidates: [hall] })).toThrow("each city");
  expect(() => chooseItineraryVenues({ ...tour, candidates: undefined })).toThrow("each city");
  expect(() => chooseItineraryVenues({ ...tour, input: { ...tour.input, desiredEvents: 1, consecutiveEvents: 1 } }))
    .toThrow("at least the number of selected cities");
});

it("reports a proposal that cannot fit travel in the tour dates", () => {
  const venues = chooseItineraryVenues(tour);
  const slowTour = { ...tour, input: { ...tour.input, endDate: "2027-01-03", consecutiveEvents: 3 } };
  const longRoads = new Map(roads).set(candidatePairKey(hall, club), null);
  const distant = { ...club, latitude: -47.6, longitude: 57.7 };
  longRoads.set(candidatePairKey(hall, distant), null);
  expect(() => proposeItinerary(slowTour, [hall, hall, distant], zones, longRoads, createId)).toThrow("do not fit");
  expect(venues).toHaveLength(3);
});

it("rejects conflicting travel and mismatched booked-event assignments on the server", () => {
  const plan = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  const dates = plan.events.map(localEventDate);
  const booked = { ...plan, events: plan.events.map((event, position) => ({ ...event, booked: position === 0 })) };
  expect(parseTourDraft({ input: tour.input, dates, candidates: tour.candidates, itinerary: booked }).itinerary).toEqual(booked);
  const conflicting = {
    ...booked, legs: booked.legs.map((leg, position) => position === 0
      ? { ...leg, mode: "road", roadDurationSeconds: 200_000 } : leg),
  };
  expect(() => parseTourDraft({ input: tour.input, dates, candidates: tour.candidates, itinerary: conflicting }))
    .toThrow("Not enough time");
  expect(() => parseTourDraft({ input: tour.input, dates, candidates: [club], itinerary: booked }))
    .toThrow("selected venue");
});

it("formats local time correctly across daylight saving and rejects nonexistent local times", () => {
  const startsAt = parseLocalDateTime("2027-07-01T20:00", "America/Los_Angeles");
  expect(startsAt).toBe("2027-07-02T03:00:00.000Z");
  expect(localDateTimeInput({ startsAt, timeZone: "America/Los_Angeles" })).toBe("2027-07-01T20:00");
  expect(() => parseLocalDateTime("2027-03-14T02:30", "America/Los_Angeles")).toThrow("does not exist");
  expect(directDistanceKilometers(hall, hall)).toBe(0);
  expect(flightDurationSeconds(hall, hall, 120)).toBe(0);
  expect(flightDurationSeconds(hall, club, 120)).toBeGreaterThan(7_200);
});

it("formats local dates and midnight correctly on either side of a UTC day", () => {
  const startsAt = "2027-01-01T08:00:00.000Z";
  const pacific = { startsAt, timeZone: "America/Los_Angeles" };
  const hawaii = { startsAt, timeZone: "Pacific/Honolulu" };
  expect(localDateTimeInput(pacific)).toBe("2027-01-01T00:00");
  expect(localEventDate(pacific)).toBe("2027-01-01");
  expect(localDateTimeInput(hawaii)).toBe("2026-12-31T22:00");
  expect(localEventDate(hawaii)).toBe("2026-12-31");
});

it("rebuilds routes after reordering events and preserves chosen travel for unchanged connections", () => {
  const plan = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  const updated = applyItineraryRouting(plan, tour.candidates ?? [], { zones, roads });
  expect(updated.legs).toEqual(plan.legs);
  const reversed = { ...plan, events: [plan.events[2], plan.events[0], plan.events[1]] };
  const reverseRoads = new Map(roads).set(candidatePairKey(club, hall), road);
  const reordered = applyItineraryRouting(reversed, tour.candidates ?? [], { zones, roads: reverseRoads });
  expect(reordered.legs[0]).toMatchObject({
    fromEventId: plan.events[2].id, toEventId: plan.events[0].id, roadDurationSeconds: road.durationSeconds,
  });
  expect(reordered.legs[1]).toEqual(plan.legs[0]);
  expect(() => applyItineraryRouting(plan, [hall], { zones, roads })).toThrow("no longer selected");
  expect(() => applyItineraryRouting(plan, tour.candidates ?? [], { zones: new Map(), roads })).toThrow("time zone");
  expect(() => applyItineraryRouting(plan, tour.candidates ?? [], { zones, roads: new Map() })).toThrow("not been calculated");
});

it("preserves the local date and time when a venue changes time zones", () => {
  const plan = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  const eastern = new Map(zones).set(hall.id, "America/New_York");
  const updated = applyItineraryRouting(plan, tour.candidates ?? [], { zones: eastern, roads });
  expect(localDateTimeInput(updated.events[0])).toBe(localDateTimeInput(plan.events[0]));
  expect(updated.events[0].startsAt).toBe("2027-01-02T01:00:00.000Z");
});

it("groups the tour range by month and moves events without changing their local time", () => {
  const plan = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  expect(itineraryCalendarMonths("2027-01-31", "2027-02-02")).toEqual([
    { label: "January 2027", days: ["2027-01-31"] },
    { label: "February 2027", days: ["2027-02-01", "2027-02-02"] },
  ]);
  const moved = moveItineraryEventToDate(plan, plan.events[0].id, "2027-01-06", "2027-01-01", "2027-01-10");
  expect(moved.events.map(localEventDate)).toEqual(["2027-01-02", "2027-01-04", "2027-01-06"]);
  expect(localDateTimeInput(moved.events[2])).toBe("2027-01-06T20:00");
  expect(() => moveItineraryEventToDate(plan, plan.events[0].id, "2027-01-02", "2027-01-01", "2027-01-10"))
    .toThrow("already an event");
  expect(() => moveItineraryEventToDate(plan, plan.events[0].id, "2027-01-11", "2027-01-01", "2027-01-10"))
    .toThrow("within the tour range");
});

it("rejects incomplete, duplicated or mismatched itinerary events and connections", () => {
  const plan = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  const dates = plan.events.map(localEventDate);
  const candidates = tour.candidates ?? [];
  expect(() => validateItinerary({ ...plan, legs: [] }, tour.input, dates, candidates)).toThrow("connection");
  expect(() => validateItinerary({ ...plan, events: [plan.events[0], plan.events[0], plan.events[2]] },
    tour.input, dates, candidates)).toThrow("unique ID");
  expect(() => validateItinerary(plan, tour.input, ["2027-01-02", ...dates.slice(1)], candidates)).toThrow("local dates");
  expect(() => validateItinerary({ ...plan, legs: [{ ...plan.legs[0], toEventId: plan.events[2].id }, plan.legs[1]] },
    tour.input, dates, candidates)).toThrow("event order");
  expect(() => validateItinerary({ ...plan, legs: [{ ...plan.legs[0], roadDurationSeconds: null }, plan.legs[1]] },
    tour.input, dates, candidates)).toThrow("road route");
  expect(() => validateItinerary({ ...plan, legs: [{
    ...plan.legs[0], roadDurationSeconds: null, roadDistanceMeters: null, mode: "road",
  }, plan.legs[1]] }, tour.input, dates, candidates)).toThrow("road route");
  expect(() => validateItinerary({ ...plan, events: plan.events.map((event) => ({ ...event, candidateId: hall.id })) },
    tour.input, dates, candidates)).toThrow("each selected city");
});

it("chooses nearby cities and reports missing routing or invalid local dates", () => {
  const denver = { id: "denver", label: "Denver, CO", region: "US-CO", longitude: -104.9, latitude: 39.7 };
  const venue = { ...hall, id: "denver-hall", cityId: denver.id, city: denver.label,
    region: denver.region, longitude: denver.longitude, latitude: denver.latitude };
  const threeCities: TourRecord = {
    ...tour, input: { ...tour.input, area: { type: "cities",
      cities: [seattle.label, denver.label, portland.label], locations: [seattle, denver, portland] } },
    candidates: [hall, venue, club],
  };
  expect(chooseItineraryVenues(threeCities).map((candidate) => candidate.id)).toEqual(["hall", "club", "denver-hall"]);
  expect(() => chooseItineraryVenues({ ...tour, input: { ...tour.input, area: undefined } })).toThrow("at least one city");
  expect(() => eventStartInZone("2027-02-31", "20:00", "America/Los_Angeles")).toThrow("local date");
  expect(() => proposeItinerary(tour, [hall], new Map(), roads, createId)).toThrow("time zone");
  expect(() => proposeItinerary(tour, [hall, club], zones, new Map(), createId)).toThrow("not been calculated");
});

it("adds extra travel days when crossing the international date line", () => {
  const origin = { ...hall, longitude: -160, latitude: 0 };
  const destination = { ...club, longitude: 20, latitude: 0 };
  const travelZones = new Map([[origin.id, "Etc/GMT+12"], [destination.id, "Pacific/Kiritimati"]]);
  const unavailable = new Map([[candidatePairKey(origin, destination), null]]);
  const plan = proposeItinerary({ ...tour, input: { ...tour.input, desiredEvents: 2 } },
    [origin, destination], travelZones, unavailable, createId);
  expect(plan.events.map(localEventDate)).toEqual(["2027-01-01", "2027-01-04"]);
  expect(() => proposeItinerary({ ...tour, input: { ...tour.input, desiredEvents: 2, endDate: "2027-01-02" } },
    [origin, destination], travelZones, unavailable, createId)).toThrow("do not fit");
});

it("rejects an itinerary without event dates or selected venue candidates", () => {
  const itinerary = proposeItinerary(tour, chooseItineraryVenues(tour), zones, roads, createId);
  expect(() => parseTourDraft({ input: tour.input, dates: [], candidates: tour.candidates, itinerary }))
    .toThrow("requires event dates");
  expect(() => parseTourDraft({ input: tour.input, dates: itinerary.events.map(localEventDate), itinerary }))
    .toThrow("selected venue candidate");
});
