import { JSON_CONTENT_TYPE, JSON_CONTENT_TYPE_HEADER, MAX_TOUR_BODY_BYTES } from "@/constants";

export class BadRequestError extends Error {}
export class UnsupportedMediaTypeError extends Error {}

export const readJsonBody = async (request: Request): Promise<string> => {
  if (request.headers.get(JSON_CONTENT_TYPE_HEADER)?.split(";")[0].trim() !== JSON_CONTENT_TYPE) {
    throw new UnsupportedMediaTypeError();
  }
  if (request.body === null) throw new BadRequestError("Request body is required.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > MAX_TOUR_BODY_BYTES) {
      await reader.cancel();
      throw new BadRequestError("Request body is too large.");
    }
    text += decoder.decode(value, { stream: true });
  }
};
