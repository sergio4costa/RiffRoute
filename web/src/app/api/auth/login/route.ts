import { createHash, timingSafeEqual } from "node:crypto";
import { AUTH_MAX_PASSWORD_LENGTH, AUTH_MIN_PASSWORD_LENGTH, HTTP_STATUS } from "@/constants";
import { getAuthSecrets, getAuthSession, isSameOriginMutation, readAuthSecret } from "@/server/auth";

export const POST = async (request: Request): Promise<Response> => {
  if (!isSameOriginMutation(request)) return new Response("Cross-origin requests are not allowed.", { status: HTTP_STATUS.forbidden });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Invalid form.", { status: HTTP_STATUS.badRequest });
  }
  const supplied = form.get("password");
  if (typeof supplied !== "string" || supplied.length > AUTH_MAX_PASSWORD_LENGTH) {
    return new Response("Invalid password.", { status: HTTP_STATUS.badRequest });
  }
  const { passwordArn, region } = getAuthSecrets();
  const password = await readAuthSecret(passwordArn, region, AUTH_MIN_PASSWORD_LENGTH);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(supplied), digest(password))) {
    return Response.json({ error: "Invalid password." }, { status: HTTP_STATUS.unauthorized });
  }
  const session = await getAuthSession();
  session.authenticated = true;
  await session.save();
  return Response.json({ authenticated: true });
};
