export { TOURS_API_PATH } from "../../../shared/constants.ts";
export const TOURS_CURSOR_PARAMETER = "cursor";
export const MAX_TOUR_BODY_BYTES = 262_144;
export const HTTP_STATUS = {
  ok: 200, created: 201, seeOther: 303, badRequest: 400, unauthorized: 401, forbidden: 403,
  notFound: 404, conflict: 409, unsupportedMediaType: 415,
  tooManyRequests: 429, internalServerError: 500, badGateway: 502,
  serviceUnavailable: 503, gatewayTimeout: 504,
} as const;
export const TRANSIENT_STATUS_CODES: ReadonlySet<number> = new Set([
  HTTP_STATUS.tooManyRequests, HTTP_STATUS.internalServerError, HTTP_STATUS.badGateway,
  HTTP_STATUS.serviceUnavailable, HTTP_STATUS.gatewayTimeout,
]);
export const TRANSIENT_ERROR_NAMES: ReadonlySet<string> = new Set([
  "ThrottlingException", "TooManyRequestsException", "InternalServerException",
  "ServiceUnavailableException", "ModelTimeoutException", "TimeoutError",
]);
export const MAX_CALL_BUDGET_MS = 25_000;
export const SDK_SINGLE_ATTEMPT = 1;
export const QUERY_AUTOMATIC_RETRIES = false;
export const EXTERNAL_PROVIDER = { location: "location", website: "website" } as const;
export const CLIENT_OPERATION = { location: "calculateRoutes" } as const;
export const CLIENT_AUTOMATIC_RETRIES = { location: true } as const;
export const IDEMPOTENT_RETRY_SAFETY = "idempotent";
export const HTTP_METHOD = { post: "POST", delete: "DELETE" } as const;
export const CLIENTS_REGION = "us-west-2";
export const JSON_CONTENT_TYPE = "application/json";
export const JSON_CONTENT_TYPE_HEADER = "Content-Type";
export const CACHE_CONTROL_HEADER = "Cache-Control";
export const CACHE_NO_STORE = "no-store";
export const PAYLOAD_HASH_HEADER = "x-amz-content-sha256";
export const PAYLOAD_HASH_ALGORITHM = "SHA-256";
export const HEX_RADIX = 16;
export const HEX_BYTE_LENGTH = 2;
export const HEX_ZERO_PADDING = "0";
