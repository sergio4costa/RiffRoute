import "server-only";
import { cookies } from "next/headers";
import { getIronSession } from "iron-session";
import { AUTH_MIN_SESSION_SECRET_LENGTH, AUTH_SESSION_SECONDS } from "@/constants";
import { getAuthSecrets, readAuthSecret } from "./secrets";
import { isProduction } from "../configuration";

interface SessionData {
  authenticated: boolean;
}

export const getAuthSession = async () => {
  const { region, sessionArn } = getAuthSecrets();
  const password = await readAuthSecret(sessionArn, region, AUTH_MIN_SESSION_SECRET_LENGTH);
  const secure = isProduction();
  return getIronSession<SessionData>(await cookies(), {
    cookieName: secure ? "__Host-riffroute-session" : "riffroute-session",
    password,
    ttl: AUTH_SESSION_SECONDS,
    cookieOptions: { httpOnly: true, secure, sameSite: "strict", path: "/" },
  });
};
