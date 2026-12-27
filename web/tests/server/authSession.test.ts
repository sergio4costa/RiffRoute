/** @jest-environment node */
import { getAuthSession } from "@/server/auth/session";
import { readAuthSecret } from "@/server/auth/secrets";

jest.mock("server-only", () => ({}));
jest.mock("@/server/auth/secrets", () => ({
  getAuthSecrets: () => ({ sessionArn: "session", region: "us-west-2" }),
  readAuthSecret: jest.fn().mockResolvedValue("s".repeat(64)),
}));

const jar = new Map<string, string>();
jest.mock("next/headers", () => ({
  cookies: () => Promise.resolve({
    get: (name: string) => jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));

it("persists an authenticated session and rejects a tampered cookie", async () => {
  const session = await getAuthSession();
  expect(readAuthSecret).toHaveBeenCalledWith("session", "us-west-2", 32);
  expect(session.authenticated).toBeUndefined();
  session.authenticated = true;
  await session.save();
  expect((await getAuthSession()).authenticated).toBe(true);
  jar.set("riffroute-session", "tampered");
  expect((await getAuthSession()).authenticated).toBeUndefined();
  (await getAuthSession()).destroy();
});
