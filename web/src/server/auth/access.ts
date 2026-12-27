import "server-only";
import { HTTP_STATUS } from "@/constants";
import { getAuthSession } from "./session";

type RequestHandler = (request: Request) => Promise<Response>;

export const isSameOriginMutation = (request: Request): boolean =>
  request.headers.get("sec-fetch-site") === "same-origin";

export const withAuth = (handler: RequestHandler): RequestHandler => async (request) => {
  const session = await getAuthSession();
  if (session.authenticated !== true) {
    return Response.json({ error: "Authentication required." }, { status: HTTP_STATUS.unauthorized });
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !isSameOriginMutation(request)) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: HTTP_STATUS.forbidden });
  }
  return handler(request);
};
