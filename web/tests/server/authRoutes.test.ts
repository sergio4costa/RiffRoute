/** @jest-environment node */
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { getAuthSession, readAuthSecret } from "@/server/auth";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth", () => ({
  getAuthSecrets: () => ({ passwordArn: "test-password-arn", region: "us-west-2" }),
  getAuthSession: jest.fn(),
  isSameOriginMutation: (request: Request) => request.headers.get("sec-fetch-site") === "same-origin",
  readAuthSecret: jest.fn(),
}));

const password = "a".repeat(40);
const save = jest.fn<Promise<void>, []>().mockResolvedValue();
const destroy = jest.fn();
const session = { authenticated: false, save, destroy, updateConfig: () => {} };
const formRequest = (value: string, site = "same-origin") => new Request("https://example.test/api/auth/login", {
  method: "POST", headers: { "Sec-Fetch-Site": site, "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ password: value }),
});

beforeEach(() => {
  jest.clearAllMocks();
  session.authenticated = false;
  jest.mocked(readAuthSecret).mockResolvedValue(password);
  jest.mocked(getAuthSession).mockResolvedValue(session);
});

it("sets a session only when the shared password is correct", async () => {
  const invalid = await login(formRequest("incorrect"));
  expect(invalid.status).toBe(401);
  expect(save).not.toHaveBeenCalled();
  const valid = await login(formRequest(password));
  expect(await valid.json()).toEqual({ authenticated: true });
  expect(readAuthSecret).toHaveBeenCalledWith("test-password-arn", "us-west-2", 8);
  expect(session.authenticated).toBe(true);
  expect(save).toHaveBeenCalledTimes(1);
});

it("accepts a configured password of exactly eight characters", async () => {
  jest.mocked(readAuthSecret).mockResolvedValue("a".repeat(8));
  expect((await login(formRequest("a".repeat(8)))).status).toBe(200);
});

it("rejects cross-origin and invalid login requests", async () => {
  expect((await login(formRequest(password, "cross-site"))).status).toBe(403);
  expect((await login(formRequest("x".repeat(129)))).status).toBe(400);
  const malformed = new Request("https://example.test/api/auth/login", {
    method: "POST", headers: { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: "{}",
  });
  expect((await login(malformed)).status).toBe(400);
  const empty = new Request("https://example.test/api/auth/login", {
    method: "POST", headers: { "Sec-Fetch-Site": "same-origin", "Content-Type": "application/x-www-form-urlencoded" }, body: "",
  });
  expect((await login(empty)).status).toBe(400);
  expect(readAuthSecret).not.toHaveBeenCalled();
});

it("clears the session on same-origin logout", async () => {
  expect((await logout(new Request("https://example.test/api/auth/logout", { method: "POST" }))).status).toBe(403);
  const response = await logout(new Request("https://example.test/api/auth/logout", {
    method: "POST", headers: { "Sec-Fetch-Site": "same-origin" },
  }));
  expect(response.headers.get("Location")).toBe("/login");
  expect(destroy).toHaveBeenCalledTimes(1);
});
