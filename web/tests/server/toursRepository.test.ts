/** @jest-environment node */
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { getToursRepository, LocationQuotaExceededError, TourConflictError, ToursRepository, type ToursDatabase } from "@/server/repositories";

jest.mock("server-only", () => ({}));

const id = "7032321a-853f-484d-b48c-766c85cb403f";
const draft = {
  input: { name: "Tour", startDate: "2027-01-01", endDate: "2027-01-03",
    desiredEvents: 2, consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 } },
  dates: ["2027-01-01", "2027-01-03"],
};
const record = { id, version: 1, updatedAt: "2027-01-01T00:00:00.000Z", ...draft };

describe("Tours repository", () => {
  const query = jest.fn<ReturnType<ToursDatabase["query"]>, Parameters<ToursDatabase["query"]>>();
  const put = jest.fn<ReturnType<ToursDatabase["put"]>, Parameters<ToursDatabase["put"]>>();
  const remove = jest.fn<ReturnType<ToursDatabase["delete"]>, Parameters<ToursDatabase["delete"]>>();
  const update = jest.fn<ReturnType<ToursDatabase["update"]>, Parameters<ToursDatabase["update"]>>();
  const repository = new ToursRepository({ query, put, delete: remove, update }, "tours");

  beforeEach(() => {
    query.mockReset();
    put.mockReset();
    remove.mockReset();
    update.mockReset();
  });

  it("uses a bounded consistent query and returns a cursor for the next page", async () => {
    query.mockResolvedValueOnce({
      $metadata: {},
      Items: [{ ...record, scope: "shared-demo", tourId: id }],
      LastEvaluatedKey: { scope: "shared-demo", tourId: id },
    });
    await expect(repository.list()).resolves.toEqual({ tours: [record], nextCursor: id });
    expect(query.mock.calls[0][0]).toMatchObject({
      Limit: 20,
      ConsistentRead: true,
      KeyConditionExpression: "#scope = :scope",
      ExpressionAttributeNames: { "#scope": "scope" },
      ExpressionAttributeValues: { ":scope": "shared-demo" },
    });
    query.mockResolvedValueOnce({ $metadata: {}, Items: [] });
    await expect(repository.list(id)).resolves.toEqual({ tours: [] });
    expect(query.mock.calls[1][0].ExclusiveStartKey).toEqual({ scope: "shared-demo", tourId: id });
    query.mockResolvedValueOnce({ $metadata: {} });
    await expect(repository.list()).resolves.toEqual({ tours: [] });
  });

  it("rejects malformed or mismatched stored records", async () => {
    query.mockResolvedValueOnce({ $metadata: {}, Items: [{ ...record, scope: "shared-demo", tourId: "bad" }] });
    await expect(repository.list()).rejects.toThrow("Invalid stored tour");
    query.mockResolvedValueOnce({ $metadata: {}, Items: [
      { ...record, scope: "shared-demo", tourId: id },
      { ...record, input: { name: "Older tour", startDate: "2027-01-01", endDate: "2027-01-03" },
        scope: "shared-demo", tourId: id },
    ] });
    await expect(repository.list()).rejects.toThrow("Invalid stored tour");
  });

  it("returns saved candidates", async () => {
    const candidate = { id: "venue", name: "Hall", cityId: "city", city: "Houston, TX",
      region: "US-TX", longitude: -95.4, latitude: 29.7 };
    query.mockResolvedValueOnce({ $metadata: {}, Items: [
      { ...record, scope: "shared-demo", tourId: id, candidates: [candidate] },
    ] });
    await expect(repository.list()).resolves.toEqual({ tours: [{ ...record, candidates: [candidate] }] });
  });

  it("restores a saved itinerary and booking status when listing tours", async () => {
    const itinerary = {
      events: [{ id, candidateId: "venue", startsAt: "2027-01-02T04:00:00.000Z",
        timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true }],
      legs: [], flightOverheadMinutes: 120,
    };
    query.mockResolvedValueOnce({ $metadata: {}, Items: [
      { ...record, scope: "shared-demo", tourId: id, itinerary },
    ] });
    await expect(repository.list()).resolves.toEqual({ tours: [{ ...record, itinerary }] });
  });

  it("guards creation and updates against overwrites and stale versions", async () => {
    put.mockResolvedValue({ $metadata: {} });
    const created = await repository.save(id, 0, draft);
    expect(created.version).toBe(1);
    const create = put.mock.calls[0][0];
    expect(create).toMatchObject({
      Item: { scope: "shared-demo", tourId: id },
      ConditionExpression: "attribute_not_exists(#scope)",
      ExpressionAttributeNames: { "#scope": "scope" },
    });
    const updated = await repository.save(id, 1, draft);
    expect(updated.version).toBe(2);
    const update = put.mock.calls[1][0];
    expect(update).toMatchObject({
      ConditionExpression: "attribute_exists(#scope) AND #version = :version",
      ExpressionAttributeNames: { "#scope": "scope", "#version": "version" },
      ExpressionAttributeValues: { ":version": 1 },
    });
  });

  it("translates conditional failures but preserves other database errors", async () => {
    put.mockRejectedValueOnce(new ConditionalCheckFailedException({ message: "conflict", $metadata: {} }));
    await expect(repository.save(id, 0, draft)).rejects.toBeInstanceOf(TourConflictError);
    put.mockRejectedValueOnce(new Error("unavailable"));
    await expect(repository.save(id, 1, draft)).rejects.toThrow("unavailable");
  });

  it("deletes only the expected version and reports conflicts", async () => {
    remove.mockResolvedValueOnce({ $metadata: {} });
    await repository.delete(id, 1);
    expect(remove).toHaveBeenCalledWith(expect.objectContaining({
      Key: { scope: "shared-demo", tourId: id },
      ConditionExpression: "attribute_exists(#scope) AND #version = :version",
      ExpressionAttributeValues: { ":version": 1 },
    }));
    remove.mockRejectedValueOnce(new ConditionalCheckFailedException({ message: "conflict", $metadata: {} }));
    await expect(repository.delete(id, 1)).rejects.toBeInstanceOf(TourConflictError);
    remove.mockRejectedValueOnce(new Error("unavailable"));
    await expect(repository.delete(id, 1)).rejects.toThrow("unavailable");
  });

  it("atomically reserves each daily Location call and rejects calls beyond the limit", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2027-01-02T23:59:59.000Z"));
    update.mockResolvedValue({ $metadata: {} });
    const signal = new AbortController().signal;
    await repository.reserveLocationCall(500, signal);
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      Key: { scope: "location-quota", tourId: "2027-01-02" },
      ConditionExpression: "attribute_not_exists(#count) OR #count < :limit",
      UpdateExpression: "SET #expires = :expires ADD #count :one",
      ExpressionAttributeValues: { ":one": 1, ":limit": 500, ":expires": 1799193599 },
    }), signal);
    jest.setSystemTime(new Date("2027-01-03T00:00:00.000Z"));
    await repository.reserveLocationCall(500);
    expect(update.mock.calls[1][0].Key).toEqual({ scope: "location-quota", tourId: "2027-01-03" });
    update.mockRejectedValueOnce(new ConditionalCheckFailedException({ message: "full", $metadata: {} }));
    await expect(repository.reserveLocationCall(500)).rejects.toBeInstanceOf(LocationQuotaExceededError);
    update.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(repository.reserveLocationCall(500)).rejects.toThrow("database unavailable");
    const aborted = new AbortController();
    aborted.abort();
    await expect(repository.reserveLocationCall(500, aborted.signal)).rejects.toThrow();
    expect(update).toHaveBeenCalledTimes(4);
    jest.useRealTimers();
  });

  it("requires configuration and reuses the configured client", () => {
    const tableName = process.env.TOURS_TABLE_NAME;
    const region = process.env.AWS_REGION;
    delete process.env.TOURS_TABLE_NAME;
    delete process.env.AWS_REGION;
    expect(() => getToursRepository()).toThrow();
    process.env.TOURS_TABLE_NAME = "tours";
    process.env.AWS_REGION = "us-west-2";
    expect(getToursRepository()).toBe(getToursRepository());
    if (tableName === undefined) delete process.env.TOURS_TABLE_NAME;
    else process.env.TOURS_TABLE_NAME = tableName;
    if (region === undefined) delete process.env.AWS_REGION;
    else process.env.AWS_REGION = region;
  });
});
