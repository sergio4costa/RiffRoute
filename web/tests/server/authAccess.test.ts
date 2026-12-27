/** @jest-environment node */
import { getAuthSession } from "@/server/auth/session";
import { withAuth } from "@/server/auth/access";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth/session", () => ({ getAuthSession: jest.fn() }));

const session = jest.mocked(getAuthSession);
const handler = jest.fn(() => Promise.resolve(new Response("protected")));
const protectedHandler = withAuth(handler);
const makeSession = (authenticated: boolean): Awaited<ReturnType<typeof getAuthSession>> => ({
  authenticated, save: async () => {}, destroy: () => {}, updateConfig: () => {},
});

beforeEach(() => {
  jest.clearAllMocks();
});

it("rejects anonymous API requests without invoking the handler", async () => {
  session.mockResolvedValueOnce(makeSession(false));
  const response = await protectedHandler(new Request("https://example.test/api/tours"));
  expect(response.status).toBe(401);
  expect(handler).not.toHaveBeenCalled();
});

it("requires same-origin browser metadata for state-changing requests", async () => {
  session.mockResolvedValue(makeSession(true));
  const crossOrigin = new Request("https://example.test/api/tours", { method: "DELETE", headers: { "Sec-Fetch-Site": "cross-site" } });
  expect((await protectedHandler(crossOrigin)).status).toBe(403);
  expect((await protectedHandler(new Request("https://example.test/api/tours", { method: "POST" }))).status).toBe(403);
  const sameOrigin = new Request("https://example.test/api/tours", { method: "POST", headers: { "Sec-Fetch-Site": "same-origin" } });
  expect(await (await protectedHandler(sameOrigin)).text()).toBe("protected");
  expect(await (await protectedHandler(new Request("https://example.test/api/tours"))).text()).toBe("protected");
  expect(handler).toHaveBeenCalledTimes(2);
});
