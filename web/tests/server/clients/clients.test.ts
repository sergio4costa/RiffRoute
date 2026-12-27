/** @jest-environment node */
import { describe, expect, it, jest } from "@jest/globals";
import { AmazonLocationClient, type LocationRequester } from "@/server/clients";
import { ApiTransport, type ClientDiagnostics } from "../../../src/server/infrastructure/http";
import { routeRequest, routeResponse, transportSettings } from "./fixtures";

jest.mock("server-only", () => ({}));

describe("Amazon Location client", () => {
  it("validates coordinates and requests geometry usable by MapLibre", async () => {
    const request = jest.fn<LocationRequester>().mockResolvedValue(routeResponse);
    const client = new AmazonLocationClient(
      new ApiTransport("location", transportSettings, jest.fn<ClientDiagnostics>()), request,
    );
    await expect(client.calculateRoutes(routeRequest)).resolves.toEqual([{
      distanceMeters: 1_000, durationSeconds: 300,
      legs: [[[-122.3, 47.6], [-122.4, 47.7]]],
    }]);
    expect(request.mock.calls[0][0].input).toEqual({
      Origin: routeRequest.origin, Destination: routeRequest.destination,
      TravelMode: "Car", LegGeometryFormat: "Simple",
    });
    expect(request.mock.calls[0][1].abortSignal).toBeInstanceOf(AbortSignal);
    expect(() => client.calculateRoutes({ ...routeRequest, origin: [181, 0] })).toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("rejects missing route geometry instead of returning an empty success", async () => {
    const request = jest.fn<LocationRequester>().mockResolvedValue({
      Routes: [{ Summary: { Distance: 10, Duration: 2 }, Legs: [] }],
    });
    const client = new AmazonLocationClient(
      new ApiTransport("location", transportSettings, jest.fn<ClientDiagnostics>()), request,
    );
    await expect(client.calculateRoutes(routeRequest)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
