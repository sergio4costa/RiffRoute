import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LoginForm } from "@/features/auth";
import { sendBody } from "@/services";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
jest.mock("@/services", () => ({ sendBody: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
});

it("submits a form-encoded password and opens the workspace on success", async () => {
  jest.mocked(sendBody).mockResolvedValueOnce(new Response(null, { status: 200 }));
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test password" } });
  fireEvent.click(screen.getByRole("button", { name: "Enter workspace" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  expect(sendBody).toHaveBeenCalledWith("/api/auth/login", "POST", "password=test+password", "application/x-www-form-urlencoded");
});

it.each([
  [401, "Incorrect password. Please try again."],
  [500, "Unable to sign in. Please try again."],
])("reports login failures", async (status, message) => {
  jest.mocked(sendBody).mockResolvedValueOnce(new Response(null, { status }));
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test" } });
  fireEvent.click(screen.getByRole("button", { name: "Enter workspace" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(message);
  expect(push).not.toHaveBeenCalled();
});

it("reports network failures", async () => {
  jest.mocked(sendBody).mockRejectedValueOnce(new Error("network"));
  render(<LoginForm />);
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test" } });
  fireEvent.click(screen.getByRole("button", { name: "Enter workspace" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Check your connection");
});
