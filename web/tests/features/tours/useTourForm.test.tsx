import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { z, ZodError } from "zod";
import { formatTourError, type TourRecord } from "@/features/tours/business";
import { useTourForm } from "@/features/tours/hooks";
import { saveTour } from "@/features/tours/services";

jest.mock("@/features/tours/services", () => ({ saveTour: jest.fn() }));

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

it("reports a missing form and unexpected validation failures", () => {
  const { result } = renderHook(() => useTourForm(undefined, undefined, [], jest.fn(), jest.fn()), { wrapper });
  const { getByTestId } = render(<form data-testid="tour" onSubmit={(event) => { result.current.submit(event); }} />);
  fireEvent.submit(getByTestId("tour"));
  expect(result.current.error).toBe("The form is unavailable.");
  const form = document.createElement("form");
  for (const name of [
    "name", "venueCapacityMin", "venueCapacityMax",
    "desiredEvents", "consecutiveEvents", "restDays",
  ]) {
    const field = document.createElement("input");
    field.name = name;
    form.append(field);
  }
  result.current.formRef.current = form;
  fireEvent.submit(getByTestId("tour"));
  expect(result.current.error).not.toBe("");
  expect(formatTourError("unexpected")).toBe("Unable to validate the tour.");
  expect(formatTourError(new ZodError([]))).toBe("Invalid tour details.");
  const issue = z.string().safeParse(42);
  if (!issue.success) expect(formatTourError(issue.error)).toContain("expected string");
});

it("preserves an existing itinerary when saving tour details directly", async () => {
  const city = { id: "seattle", label: "Seattle, WA", region: "US-WA", longitude: -122, latitude: 47 };
  const candidate = { id: "hall", name: "Hall", cityId: city.id, city: city.label,
    region: city.region, longitude: city.longitude, latitude: city.latitude };
  const itinerary = {
    events: [{ id: "10000000-0000-4000-8000-000000000001", candidateId: candidate.id,
      startsAt: "2027-01-02T04:00:00.000Z", timeZone: "America/Los_Angeles", durationMinutes: 120, booked: true }],
    legs: [], flightOverheadMinutes: 120,
  };
  const tour: TourRecord = {
    id: "10000000-0000-4000-8000-000000000002", version: 1, updatedAt: "2027-01-01T00:00:00.000Z",
    input: { name: "Tour", startDate: "2027-01-01", endDate: "2027-01-10", desiredEvents: 1,
      consecutiveEvents: 1, restDays: 1, venueCapacityRange: { min: 50, max: 200 },
      area: { type: "cities", cities: [city.label], locations: [city] } },
    dates: ["2027-01-01"], candidates: [candidate], itinerary,
  };
  jest.mocked(saveTour).mockResolvedValueOnce({ ...tour, version: 2 });
  const onSaved = jest.fn();
  const { result } = renderHook(() => useTourForm(tour, tour.input.area, [candidate], onSaved, jest.fn()), { wrapper });
  const form = document.createElement("form");
  for (const [name, value] of Object.entries({
    name: "Updated tour", venueCapacityMin: "50", venueCapacityMax: "200",
    desiredEvents: "1", consecutiveEvents: "1", restDays: "1",
  })) {
    const field = document.createElement("input");
    field.name = name;
    field.value = value;
    form.append(field);
  }
  result.current.formRef.current = form;
  const { getByTestId } = render(<form data-testid="tour" onSubmit={(event) => { result.current.submit(event); }} />);
  fireEvent.submit(getByTestId("tour"));
  await waitFor(() => { expect(saveTour).toHaveBeenCalledTimes(1); });
  expect(jest.mocked(saveTour).mock.calls[0][2]).toMatchObject({
    input: { name: "Updated tour" }, dates: tour.dates, candidates: [candidate], itinerary,
  });
  await waitFor(() => { expect(onSaved).toHaveBeenCalledWith({ ...tour, version: 2 }); });
});

