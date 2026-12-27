/** @jest-environment node */
import { GeoPlacesClient, ReverseGeocodeCommand } from "@aws-sdk/client-geo-places";
import { CalculateRoutesCommand, GeoRoutesClient } from "@aws-sdk/client-geo-routes";
import type * as PlacesSdk from "@aws-sdk/client-geo-places";
import type * as RoutesSdk from "@aws-sdk/client-geo-routes";
import { createItineraryLocationClient } from "@/server/clients";
import { itineraryLocation } from "@/server/tours/location";
import { getToursRepository } from "@/server/repositories";

const mockPlaces = jest.fn<Promise<unknown>, [unknown, { abortSignal?: AbortSignal }]>();
const mockRoutes = jest.fn<Promise<unknown>, [unknown, { abortSignal?: AbortSignal }]>();
const reserve = jest.fn<Promise<void>, [AbortSignal?]>();
jest.mock("server-only", () => ({}));
jest.mock("@/server/repositories", () => ({ getToursRepository: jest.fn() }));
jest.mock("@aws-sdk/client-geo-places", () => ({
  ...jest.requireActual<typeof PlacesSdk>("@aws-sdk/client-geo-places"),
  GeoPlacesClient: jest.fn(() => ({ send: (command: unknown, options: { abortSignal?: AbortSignal }) => mockPlaces(command, options) })),
}));
jest.mock("@aws-sdk/client-geo-routes", () => ({
  ...jest.requireActual<typeof RoutesSdk>("@aws-sdk/client-geo-routes"),
  GeoRoutesClient: jest.fn(() => ({ send: (command: unknown, options: { abortSignal?: AbortSignal }) => mockRoutes(command, options) })),
}));

beforeEach(() => { jest.clearAllMocks(); reserve.mockResolvedValue(); });

it("queries stored time zones and road geometry with native SDK retries disabled", async () => {
  mockPlaces.mockResolvedValue({ ResultItems: [{ TimeZone: { Name: "America/Los_Angeles" } }] });
  mockRoutes.mockResolvedValue({ Routes: [{
    Summary: { Distance: 100, Duration: 30 },
    Legs: [{ Geometry: { LineString: [[-122, 47], [-123, 46]] } }],
  }] });
  const client = createItineraryLocationClient(reserve);
  const signal = new AbortController().signal;
  await expect(client.timeZone([-122, 47], signal)).resolves.toBe("America/Los_Angeles");
  await expect(client.road([-122, 47], [-123, 46], signal)).resolves.toEqual([{
    distanceMeters: 100, durationSeconds: 30, legs: [[[-122, 47], [-123, 46]]],
  }]);
  expect(GeoPlacesClient).toHaveBeenCalledWith({ region: "us-west-2", maxAttempts: 1 });
  expect(GeoRoutesClient).toHaveBeenCalledWith({ region: "us-west-2", maxAttempts: 1 });
  expect(mockPlaces.mock.calls[0][0]).toBeInstanceOf(ReverseGeocodeCommand);
  expect(mockRoutes.mock.calls[0][0]).toBeInstanceOf(CalculateRoutesCommand);
  expect(mockPlaces.mock.calls[0][1].abortSignal).toBeInstanceOf(AbortSignal);
  expect(reserve).toHaveBeenCalledTimes(2);
});

it("rejects malformed zone responses and accepts a missing road route", async () => {
  mockPlaces.mockResolvedValue({ ResultItems: [] });
  mockRoutes.mockResolvedValue({ Routes: [] });
  const client = createItineraryLocationClient(reserve);
  const signal = new AbortController().signal;
  await expect(client.timeZone([-122, 47], signal)).rejects.toThrow();
  await expect(client.road([-122, 47], [-123, 46], signal)).resolves.toEqual([]);
});

it("reports provider failure without leaking its message or retrying access errors", async () => {
  const failure = new Error("sensitive provider message");
  failure.name = "AccessDeniedException";
  mockPlaces.mockRejectedValue(failure);
  const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  await expect(createItineraryLocationClient(reserve).timeZone([-122, 47], new AbortController().signal))
    .rejects.toThrow("sensitive provider message");
  expect(mockPlaces).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith(expect.stringContaining('"operation":"reverseGeocodeTimeZone","errorType":"AccessDeniedException"'));
  expect(log).not.toHaveBeenCalledWith(expect.stringContaining("sensitive provider message"));
  log.mockRestore();
});

it("does not call Location when quota reservation fails", async () => {
  reserve.mockRejectedValue(new Error("Quota unavailable"));
  const client = createItineraryLocationClient(reserve);
  const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  await expect(client.timeZone([-122, 47], new AbortController().signal)).rejects.toThrow("Quota unavailable");
  await expect(client.road([-122, 47], [-123, 46], new AbortController().signal)).rejects.toThrow("Quota unavailable");
  expect(mockPlaces).not.toHaveBeenCalled();
  expect(mockRoutes).not.toHaveBeenCalled();
  log.mockRestore();
});

it("reserves a new quota unit for each provider retry", async () => {
  const transient = new Error("temporary");
  transient.name = "TimeoutError";
  mockPlaces.mockRejectedValueOnce(transient).mockResolvedValueOnce({ ResultItems: [{ TimeZone: { Name: "America/Chicago" } }] });
  const client = createItineraryLocationClient(reserve);
  await expect(client.timeZone([-95, 29], new AbortController().signal)).resolves.toBe("America/Chicago");
  expect(mockPlaces).toHaveBeenCalledTimes(2);
  expect(reserve).toHaveBeenCalledTimes(2);
});

it("requires a configured daily limit and reserves it through the shared repository", async () => {
  const oldLimit = process.env.DAILY_LOCATION_CALL_LIMIT;
  const reserveLocationCall = jest.fn<Promise<void>, [number, AbortSignal?]>().mockResolvedValue();
  jest.mocked(getToursRepository).mockReturnValue({
    reserveLocationCall, list: jest.fn(), save: jest.fn(), delete: jest.fn(),
  });
  mockPlaces.mockResolvedValue({ ResultItems: [{ TimeZone: { Name: "America/Chicago" } }] });
  const client = itineraryLocation;
  const signal = new AbortController().signal;
  process.env.DAILY_LOCATION_CALL_LIMIT = "500";
  await expect(client.timeZone([-95, 29], signal)).resolves.toBe("America/Chicago");
  expect(reserveLocationCall).toHaveBeenCalledWith(500, expect.any(AbortSignal));
  delete process.env.DAILY_LOCATION_CALL_LIMIT;
  const log = jest.spyOn(process.stderr, "write").mockImplementation(() => true);
  await expect(client.timeZone([-95, 29], signal)).rejects.toThrow();
  expect(reserveLocationCall).toHaveBeenCalledTimes(1);
  log.mockRestore();
  if (oldLimit === undefined) delete process.env.DAILY_LOCATION_CALL_LIMIT;
  else process.env.DAILY_LOCATION_CALL_LIMIT = oldLimit;
});
