import {
  HEX_BYTE_LENGTH, HEX_RADIX, HEX_ZERO_PADDING, JSON_CONTENT_TYPE_HEADER, PAYLOAD_HASH_ALGORITHM, PAYLOAD_HASH_HEADER,
} from "@/constants";

export const sendBody = async (
  path: string, method: string, body: string, contentType: string, signal?: AbortSignal,
): Promise<Response> => {
  const digest = await crypto.subtle.digest(PAYLOAD_HASH_ALGORITHM, new TextEncoder().encode(body));
  const payloadHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(HEX_RADIX).padStart(HEX_BYTE_LENGTH, HEX_ZERO_PADDING)).join("");
  return fetch(path, {
    method, ...(signal === undefined ? {} : { signal }),
    headers: { [JSON_CONTENT_TYPE_HEADER]: contentType, [PAYLOAD_HASH_HEADER]: payloadHash },
    body,
  });
};
