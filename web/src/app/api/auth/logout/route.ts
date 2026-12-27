import { AUTH_LOGIN_PATH, HTTP_STATUS } from "@/constants";
import { getAuthSession, isSameOriginMutation } from "@/server/auth";

export const POST = async (request: Request): Promise<Response> => {
  if (!isSameOriginMutation(request)) return new Response("Cross-origin requests are not allowed.", { status: HTTP_STATUS.forbidden });
  const session = await getAuthSession();
  session.destroy();
  return new Response(null, { status: HTTP_STATUS.seeOther, headers: { Location: AUTH_LOGIN_PATH } });
};
