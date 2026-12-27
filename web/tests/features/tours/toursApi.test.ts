/** @jest-environment node */
import { createHash } from "node:crypto";
import { deleteTour, listTours, saveTour } from "@/features/tours/services";
import { sendBody } from "@/services";

const id = "7032321a-853f-484d-b48c-766c85cb403f";
const draft = {
  input: { name: "Tour", startDate: "2027-01-01", endDate: "2027-01-03",
    desiredEvents: 2, consecutiveEvents: 2, restDays: 1, venueCapacityRange: { min: 50, max: 200 } },
  dates: ["2027-01-01", "2027-01-03"],
};
const tour = { id, version: 1, updatedAt: "2027-01-01T00:00:00.000Z", ...draft };

describe("Tour API client", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads pages and saves validated tour data", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ tours: [tour], nextCursor: id }))
      .mockResolvedValueOnce(Response.json(tour));
    expect(await listTours(id)).toEqual({ tours: [tour], nextCursor: id });
    expect(fetcher.mock.calls[0][0]).toBe(`/api/tours?cursor=${id}`);
    expect(await saveTour(id, 0, draft)).toEqual(tour);
    expect(fetcher.mock.calls[1][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ id, version: 0, ...draft }),
      headers: {
        "Content-Type": "application/json",
        "x-amz-content-sha256": createHash("sha256")
          .update(JSON.stringify({ id, version: 0, ...draft }), "utf8").digest("hex"),
      },
    });
  });

  it("hashes the exact UTF-8 request body before saving", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json(tour));
    const unicodeDraft = { ...draft, input: { ...draft.input, name: "Gira en México" } };
    await saveTour(id, 0, unicodeDraft);
    const body = JSON.stringify({ id, version: 0, ...unicodeDraft });
    expect(fetcher).toHaveBeenCalledWith("/api/tours", expect.objectContaining({
      body,
      headers: {
        "Content-Type": "application/json",
        "x-amz-content-sha256": createHash("sha256").update(body, "utf8").digest("hex"),
      },
    }));
  });

  it("hashes the exact encoded login form for the CloudFront origin", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ authenticated: true }));
    const body = new URLSearchParams({ password: "example password" }).toString();
    await sendBody("/api/auth/login", "POST", body, "application/x-www-form-urlencoded");
    expect(fetcher).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({
      body,
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "x-amz-content-sha256": createHash("sha256").update(body, "utf8").digest("hex"),
      },
    }));
  });

  it("deletes the expected version without a request body", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ deleted: true }));
    await deleteTour(id, 1);
    expect(fetcher).toHaveBeenCalledWith(`/api/tours?id=${id}&version=1`, { method: "DELETE" });
  });

  it("surfaces API errors without treating them as successful data", async () => {
    const fetcher = jest.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ error: "Conflict" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({}, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ tours: "invalid" }));
    await expect(listTours()).rejects.toThrow("Conflict");
    await expect(listTours()).rejects.toThrow("The request failed.");
    await expect(listTours()).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("reports non-JSON responses without exposing raw server content", async () => {
    jest.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("<html>private error</html>", { status: 502 }))
      .mockResolvedValueOnce(new Response("not JSON"));
    await expect(listTours()).rejects.toThrow("The request failed (HTTP 502).");
    await expect(listTours()).rejects.toThrow("The server returned an invalid response.");
  });
});
