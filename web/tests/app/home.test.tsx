import { render, screen } from "@testing-library/react";
import RootLayout from "@/app/layout";
import HomePage from "@/app/page";
import LoginPage from "@/app/login/page";
import { getAuthSession } from "@/server/auth";
import { redirect } from "next/navigation";

jest.mock("@/server/auth", () => ({ getAuthSession: jest.fn().mockResolvedValue({ authenticated: true }) }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn(() => { throw new Error("redirect"); }),
  useRouter: () => ({ push: jest.fn() }),
}));

describe("Home page", () => {
  it("presents the dashboard in an English document", async () => {
    const home = await HomePage();
    render(
      <RootLayout params={Promise.resolve({})}>
        {home}
      </RootLayout>,
      { container: document },
    );

    expect(document.documentElement).toHaveAttribute("lang", "en");
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByText("RiffRoute")).toBeVisible();
    expect(screen.getByRole("navigation", { name: "Workspace" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Tours", level: 1 })).toBeVisible();
  });

  it("redirects anonymous visitors to the login page", async () => {
    jest.mocked(getAuthSession).mockResolvedValueOnce({
      authenticated: false, save: async () => {}, destroy: () => {}, updateConfig: () => {},
    });
    await expect(HomePage()).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("presents a password field", () => {
    render(<LoginPage />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });
});
