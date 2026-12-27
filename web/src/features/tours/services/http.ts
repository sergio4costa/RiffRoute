import { z } from "zod";
import { type HTTP_METHOD, JSON_CONTENT_TYPE } from "@/constants";
import { sendBody } from "@/services";

const errorSchema = z.object({ error: z.string() });

export const sendJson = async (
  path: string, method: (typeof HTTP_METHOD)[keyof typeof HTTP_METHOD], value: unknown, signal?: AbortSignal,
): Promise<Response> => {
  return sendBody(path, method, JSON.stringify(value), JSON_CONTENT_TYPE, signal);
};

export const readResponse = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw new Error(response.ok ? "The server returned an invalid response." : `The request failed (HTTP ${response.status}).`, { cause: error });
  }
  if (!response.ok) {
    const error = errorSchema.safeParse(body);
    throw new Error(error.success ? error.data.error : "The request failed.");
  }
  return body;
};
