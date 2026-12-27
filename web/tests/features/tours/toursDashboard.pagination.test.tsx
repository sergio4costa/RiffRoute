import { id, list, tour } from "./toursDashboardSupport";
import { ToursApp } from "@/features/tours";
import type { listTours } from "@/features/tours/services";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

it("loads more tours and reports a list error", async () => {
  list.mockResolvedValueOnce({ tours: [tour], nextCursor: id }).mockRejectedValueOnce(new Error("Offline"));
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Load more tours" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Offline");
});

it("disables pagination while the next page is loading", async () => {
  let finish: (value: Awaited<ReturnType<typeof listTours>>) => void = () => { throw new Error("Not initialized"); };
  list.mockResolvedValueOnce({ tours: [{ ...tour, dates: ["2027-01-02"] }], nextCursor: id })
    .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  render(<ToursApp />);
  expect(await screen.findByText("1 proposed event")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Load more tours" }));
  expect(await screen.findByRole("button", { name: "Loading..." })).toBeDisabled();
  finish({ tours: [] });
  await waitFor(() => { expect(screen.queryByRole("button", { name: "Loading..." })).not.toBeInTheDocument(); });
});
