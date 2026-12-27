/** @jest-environment node */
import { getAuthSecrets, readAuthSecret } from "@/server/auth/secrets";

jest.mock("server-only", () => ({}));
const send = jest.fn();
jest.mock("@aws-sdk/client-secrets-manager", () => ({
  SecretsManagerClient: jest.fn(() => ({ send })),
  GetSecretValueCommand: jest.fn((input: unknown) => input),
}));

it("validates the secret configuration and caches valid values briefly", async () => {
  const original = { ...process.env };
  process.env.AWS_REGION = "us-west-2";
  process.env.AUTH_PASSWORD_SECRET_ARN = "password";
  process.env.AUTH_SESSION_SECRET_ARN = "session";
  expect(getAuthSecrets()).toEqual({ region: "us-west-2", passwordArn: "password", sessionArn: "session" });
  send.mockResolvedValueOnce({ SecretString: "a".repeat(40) }).mockResolvedValueOnce({ SecretString: "b".repeat(40) });
  const clock = jest.spyOn(Date, "now").mockReturnValue(0);
  expect(await readAuthSecret("password", "us-west-2", 8)).toBe("a".repeat(40));
  expect(await readAuthSecret("password", "us-west-2", 8)).toBe("a".repeat(40));
  expect(send).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(60_001);
  expect(await readAuthSecret("password", "us-west-2", 8)).toBe("b".repeat(40));
  delete process.env.AUTH_SESSION_SECRET_ARN;
  expect(() => getAuthSecrets()).toThrow();
  process.env = original;
  clock.mockRestore();
});

it("fails closed when the secret is missing, invalid, or unavailable", async () => {
  send.mockResolvedValueOnce({}).mockResolvedValueOnce({ SecretString: "a".repeat(7) })
    .mockRejectedValueOnce(new Error("unavailable"));
  await expect(readAuthSecret("missing", "us-west-2", 8)).rejects.toThrow();
  await expect(readAuthSecret("short", "us-west-2", 8)).rejects.toThrow();
  await expect(readAuthSecret("offline", "us-west-2", 8)).rejects.toThrow("unavailable");
});

it("accepts an eight-character password without weakening session secret validation", async () => {
  send.mockResolvedValueOnce({ SecretString: "a".repeat(8) })
    .mockResolvedValueOnce({ SecretString: "b".repeat(31) })
    .mockResolvedValueOnce({ SecretString: "c".repeat(32) });
  expect(await readAuthSecret("eight-character-password", "us-west-2", 8)).toHaveLength(8);
  await expect(readAuthSecret("eight-character-password", "us-west-2", 32)).rejects.toThrow();
  await expect(readAuthSecret("short-session", "us-west-2", 32)).rejects.toThrow();
  expect(await readAuthSecret("valid-session", "us-west-2", 32)).toHaveLength(32);
});
