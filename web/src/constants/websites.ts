export { VENUE_WEBSITES_API_PATH } from "../../../shared/constants.ts";
export const WEBSITE_QUERY_KEY = "venue-websites";
export const WEBSITE_OPERATION = "checkWebsite";
export const WEBSITE_AUTOMATIC_RETRIES = false;
export const WEBSITE_TIMEOUT_COUNT_HEADER = "X-RiffRoute-Website-Timeouts";
export const WEBSITE_CHECK_STALE_TIME = 0;
export const WEBSITE_CIRCUIT_CACHE_SIZE = 1_000;
export const WEBSITE_CHECK_STATUS = { available: "available", unavailable: "unavailable", timeout: "timeout" } as const;
export const WEBSITE_MAX_REDIRECTS = 3;
export const WEBSITE_MAX_URL_LENGTH = 2_048;
export const WEBSITE_HTTP_PROTOCOL = "http:";
export const WEBSITE_HTTPS_PROTOCOL = "https:";
export const WEBSITE_HTTP_PORT = "80";
export const WEBSITE_HTTPS_PORT = "443";
export const WEBSITE_IPV6_FAMILY = "ipv6";
export const WEBSITE_REQUEST_METHOD = "GET";
export const WEBSITE_SUCCESS_STATUS_MIN = 200;
export const WEBSITE_SUCCESS_STATUS_MAX = 300;
export const WEBSITE_REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);
export const WEBSITE_PRIVATE_IPV4_SUBNETS = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const;
export const WEBSITE_GLOBAL_IPV6_SUBNET = ["2000::", 3] as const;
export const WEBSITE_PRIVATE_IPV6_SUBNETS = [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const;
export const WEBSITE_TRANSPORT_CONFIGURATION = {
  timeout: 5_000,
  retry: { attempts: 0, delay: 100, factor: 2, maxDelay: 100, budget: 5_000, jitter: true },
  circuitBreaker: { failures: 3, cooldown: 5_000 },
} as const;
