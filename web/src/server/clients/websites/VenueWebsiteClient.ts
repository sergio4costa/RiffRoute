import { ApiCallTimeoutError, BrokenCircuitError } from "@musicalerias/api-caller";
import { ApiTransport, HttpNetworkError, HttpStatusError } from "../../infrastructure/http";
import { createLogger } from "../../infrastructure/logging";
import { isPublicWebsiteAddress, parseWebsiteUrl, UnsafeWebsiteError } from "./websiteSafety";
import { requestWebsite, resolveWebsiteAddresses, type WebsiteResponse } from "./websiteRequest";
import {
  EXTERNAL_PROVIDER, WEBSITE_AUTOMATIC_RETRIES, WEBSITE_CHECK_STATUS, WEBSITE_CIRCUIT_CACHE_SIZE, WEBSITE_MAX_REDIRECTS,
  WEBSITE_OPERATION, WEBSITE_REDIRECT_STATUSES, WEBSITE_SUCCESS_STATUS_MAX, WEBSITE_SUCCESS_STATUS_MIN, WEBSITE_TRANSPORT_CONFIGURATION,
} from "@/constants";

interface WebsiteDependencies {
  readonly resolve: (hostname: string) => Promise<readonly string[]>;
  readonly request: (url: URL, address: string, signal?: AbortSignal) => Promise<WebsiteResponse>;
}

export type WebsiteCheckStatus = (typeof WEBSITE_CHECK_STATUS)[keyof typeof WEBSITE_CHECK_STATUS];
const logger = createLogger("website");

export class VenueWebsiteClient {
  private readonly dependencies: WebsiteDependencies;
  private readonly transports = new Map<string, ApiTransport>();

  constructor(dependencies: WebsiteDependencies) {
    this.dependencies = dependencies;
  }

  readonly check = async (value: string, signal?: AbortSignal): Promise<WebsiteCheckStatus> => {
    try {
      signal?.throwIfAborted();
      const transport = this.transportFor(parseWebsiteUrl(value).hostname);
      await transport.call(WEBSITE_OPERATION, (requestSignal) =>
        this.follow(value, WEBSITE_MAX_REDIRECTS, requestSignal), signal, WEBSITE_AUTOMATIC_RETRIES);
      return WEBSITE_CHECK_STATUS.available;
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof ApiCallTimeoutError) return WEBSITE_CHECK_STATUS.timeout;
      if (error instanceof UnsafeWebsiteError || error instanceof HttpNetworkError
        || error instanceof HttpStatusError || error instanceof BrokenCircuitError) return WEBSITE_CHECK_STATUS.unavailable;
      throw error;
    }
  };

  private readonly transportFor = (hostname: string): ApiTransport => {
    let transport = this.transports.get(hostname);
    if (transport !== undefined) this.transports.delete(hostname);
    else {
      if (this.transports.size >= WEBSITE_CIRCUIT_CACHE_SIZE) {
        const oldest = this.transports.keys().next().value;
        if (oldest !== undefined) this.transports.delete(oldest);
      }
      transport = new ApiTransport(EXTERNAL_PROVIDER.website, WEBSITE_TRANSPORT_CONFIGURATION, ({ errorType }) => {
        logger.error(WEBSITE_OPERATION, errorType);
      });
    }
    this.transports.set(hostname, transport);
    return transport;
  };

  private readonly follow = async (value: string, redirects: number, signal?: AbortSignal): Promise<void> => {
    signal?.throwIfAborted();
    const url = parseWebsiteUrl(value);
    const hostname = url.hostname.startsWith("[") ? url.hostname.slice(1, -1) : url.hostname;
    const addresses = await this.dependencies.resolve(hostname);
    signal?.throwIfAborted();
    if (addresses.length === 0 || !addresses.every(isPublicWebsiteAddress)) {
      throw new UnsafeWebsiteError("The website does not resolve exclusively to public addresses.");
    }
    // Pin the approved address while preserving the original Host header and TLS server name.
    const response = await this.dependencies.request(url, addresses[0], signal);
    if (WEBSITE_REDIRECT_STATUSES.has(response.status)) {
      if (redirects === 0 || response.location === undefined) throw new UnsafeWebsiteError("Invalid website redirect.");
      let destination: URL;
      try { destination = new URL(response.location, url); }
      catch (error) { throw new UnsafeWebsiteError("Invalid website redirect.", { cause: error }); }
      return this.follow(destination.href, redirects - 1, signal);
    }
    if (response.status < WEBSITE_SUCCESS_STATUS_MIN || response.status >= WEBSITE_SUCCESS_STATUS_MAX) {
      throw new HttpStatusError(response.status);
    }
  };
}

export const createVenueWebsiteClient = () =>
  new VenueWebsiteClient({ resolve: resolveWebsiteAddresses, request: requestWebsite });
