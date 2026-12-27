import { austin, id, list, save, texas, tour } from "./toursDashboardSupport";
import { ToursApp } from "@/features/tours";
import { deleteTour, getCities, getNationalCities, getStates } from "@/features/tours/services";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

it("shows city search failures and permits removing a selected city", async () => {
    jest.mocked(getCities).mockResolvedValueOnce([austin]).mockRejectedValueOnce(new Error("Offline"));
    const california = { ...texas, id: "ca", name: "California", region: "US-CA" };
    jest.mocked(getStates).mockResolvedValue([texas, california]);
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    await screen.findByRole("option", { name: "Texas" });
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
    fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Austin" } });
    fireEvent.click(await screen.findByRole("button", { name: "Austin TX" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Austin, TX" }));
    expect(screen.queryByText("Austin, TX")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-CA" } });
    expect(await screen.findByText(/Could not load cities/)).toBeVisible();
  });

it("suggests the most populous recorded cities when a state has no selected cities", async () => {
  const dallas = { ...austin, id: "dallas", name: "Dallas", population: 1200000 };
  const houston = { ...austin, id: "houston", name: "Houston", population: 2300000 };
  jest.mocked(getCities).mockResolvedValue([dallas, austin, houston]);
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  await screen.findByRole("option", { name: "Texas" });
  fireEvent.change(screen.getByLabelText("State"), { target: { value: "US-TX" } });
  const suggestions = await screen.findByRole("list", { name: "Suggested cities" });
  expect(suggestions.textContent).toBe("Houston TXDallas TX");
  fireEvent.click(screen.getByRole("button", { name: "Houston TX" }));
  expect(await screen.findByText("Houston, TX")).toBeVisible();
  expect(screen.queryByRole("list", { name: "Suggested cities" })).not.toBeInTheDocument();
});

it("adds cities from different states while the whole country is selected", async () => {
  const other = { ...austin, id: "austin-mn", region: "US-MN", longitude: -92, latitude: 43 };
  jest.mocked(getNationalCities).mockResolvedValue([austin, other]);
  jest.mocked(getCities).mockImplementation((region) => Promise.resolve(region === "US-TX" ? [austin] : [other]));
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  expect(screen.getByRole("option", { name: "All United States" })).toBeVisible();
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Austin" } });
  fireEvent.click(await screen.findByRole("button", { name: "Austin TX" }));
  expect(await screen.findByText("Austin, TX")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Austin" } });
  fireEvent.click(await screen.findByRole("button", { name: "Austin MN" }));
  expect(await screen.findByText("Austin, MN")).toBeVisible();
  expect(screen.getByText("2 cities selected")).toBeVisible();
  fireEvent.change(screen.getByLabelText(/What’s the tour called/), { target: { value: "Tour" } });
  fireEvent.click(screen.getByText("Choose your dates"));
  fireEvent.click(screen.getByRole("button", { name: "Choose January 1–5" }));
  fireEvent.change(screen.getByLabelText("Maximum consecutive events"), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Create my tour" }));
  await waitFor(() => { expect(save).toHaveBeenCalledTimes(1); });
  expect(save.mock.calls[0][2].input.area).toMatchObject({
    type: "cities", cities: ["Austin, TX", "Austin, MN"],
  });
});

it("reports when the national city index cannot be loaded", async () => {
  jest.mocked(getNationalCities).mockRejectedValue(new Error("Offline"));
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  fireEvent.change(screen.getByLabelText("Add cities"), { target: { value: "Austin" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load cities");
});

it("reports an unavailable state catalog", async () => {
    jest.mocked(getStates).mockRejectedValue(new Error("Offline"));
    render(<ToursApp />);
    fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load states");
});

it("confirms before deleting a tour and reports delete failures", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  jest.mocked(deleteTour).mockRejectedValueOnce(new Error("This tour has changed."));
  list.mockResolvedValue({ tours: [tour] });
  render(<ToursApp />);
  const button = await screen.findByRole("button", { name: "Delete Tour" });
  expect(button.textContent).toBe("");
  expect(screen.getByRole("button", { name: "Edit Tour" }).textContent).toBe("");
  expect(button).toHaveAttribute("title", "Delete Tour");
  expect(screen.getByRole("button", { name: "Edit Tour" })).toHaveAttribute("title", "Edit Tour");
  fireEvent.click(button);
  expect(confirm).toHaveBeenCalledWith('Permanently delete "Tour"? This affects everyone using the shared workspace.');
  expect(deleteTour).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("This tour has changed.");
  expect(deleteTour).toHaveBeenCalledWith(id, 1);
  confirm.mockRestore();
});

it("refreshes the dashboard after a confirmed deletion", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  jest.mocked(deleteTour).mockResolvedValueOnce();
  list.mockResolvedValueOnce({ tours: [tour] }).mockResolvedValue({ tours: [] });
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Delete Tour" }));
  expect(await screen.findByText("No tours yet")).toBeVisible();
  confirm.mockRestore();
});

it("validates edited dates and reports a concurrent update error", async () => {
  list.mockResolvedValue({ tours: [tour] });
  save.mockRejectedValue(new Error("This tour has changed."));
  render(<ToursApp />);
  expect(await screen.findByRole("table")).toBeVisible();
  expect(screen.getByRole("columnheader", { name: "Dates" })).toBeVisible();
  expect(screen.getByText("Jan 1, 2027 – Jan 5, 2027")).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Edit Tour" }));
  fireEvent.click(screen.getByText(/Adjust proposed dates/));
  fireEvent.change(screen.getByLabelText("Event 2"), { target: { value: "2028-01-01" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(screen.getByRole("alert")).toHaveTextContent("within the tour range");
  fireEvent.change(screen.getByLabelText("Event 2"), { target: { value: "2027-01-04" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("This tour has changed.");
  expect(save).toHaveBeenCalledWith(id, 1, expect.any(Object));
  fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
  expect(screen.getByRole("heading", { name: "Tours" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit Tour" }));
  fireEvent.click(screen.getByRole("button", { name: "Tours" }));
  expect(screen.getByRole("heading", { name: "Tours" })).toBeVisible();
});

it("prevents leaving through workspace navigation while a tour is being saved", async () => {
  let finish: (value: typeof tour) => void = () => { throw new Error("Not initialized"); };
  save.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  list.mockResolvedValue({ tours: [tour] });
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Edit Tour" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(screen.getByRole("button", { name: "Tours" })).toBeDisabled();
  finish(tour);
  await waitFor(() => { expect(screen.getByRole("button", { name: "Tours" })).toBeEnabled(); });
});

it("updates the rest minimum and adjusts capacity controls", async () => {
  render(<ToursApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Create tour" }));
  const consecutive = screen.getByLabelText("Maximum consecutive events");
  fireEvent.invalid(consecutive);
  expect(consecutive.closest("details")).toHaveAttribute("open");
  const rest = screen.getByLabelText("Rest days between runs");
  expect(screen.getByLabelText("Minimum capacity")).toHaveValue(50);
  expect(screen.getByLabelText("Maximum capacity")).toHaveValue(200);
  fireEvent.change(screen.getByLabelText("Minimum capacity slider"), { target: { value: "100" } });
  fireEvent.change(screen.getByLabelText("Maximum capacity slider"), { target: { value: "300" } });
  expect(screen.getByLabelText("Minimum capacity")).toHaveValue(100);
  expect(screen.getByLabelText("Maximum capacity")).toHaveValue(300);
  fireEvent.change(screen.getByLabelText("Minimum capacity"), { target: { value: "60" } });
  fireEvent.change(screen.getByLabelText("Maximum capacity"), { target: { value: "500" } });
  fireEvent.change(consecutive, { target: { value: "4" } });
  expect(rest).toHaveValue(2);
  fireEvent.change(consecutive, { target: { value: "5" } });
  expect(rest).toHaveValue(2);
  fireEvent.change(rest, { target: { value: "3" } });
  fireEvent.change(consecutive, { target: { value: "6" } });
  expect(rest).toHaveValue(3);
  fireEvent.change(consecutive, { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Minimum capacity"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Maximum capacity"), { target: { value: "" } });
  expect(screen.getByLabelText("Minimum capacity slider")).toHaveValue("1");
  expect(screen.getByLabelText("Maximum capacity slider")).toHaveValue("1");
});
