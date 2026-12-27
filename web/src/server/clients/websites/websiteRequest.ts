import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { HttpNetworkError } from "../../infrastructure/http";
import { WEBSITE_HTTPS_PROTOCOL, WEBSITE_REQUEST_METHOD } from "@/constants";

export interface WebsiteResponse {
  readonly status: number;
  readonly location: string | undefined;
}

export const resolveWebsiteAddresses = async (hostname: string): Promise<readonly string[]> => {
  try {
    const addresses = await lookup(hostname, { all: true });
    return addresses.map(({ address }) => address);
  } catch (error) {
    throw new HttpNetworkError(error);
  }
};

export const requestWebsite = (
  url: URL, address: string, signal?: AbortSignal,
): Promise<WebsiteResponse> => new Promise((resolve, reject) => {
  const send = url.protocol === WEBSITE_HTTPS_PROTOCOL ? httpsRequest : httpRequest;
  const request = send({
    hostname: address, servername: url.hostname, port: url.port || undefined,
    path: url.pathname + url.search, method: WEBSITE_REQUEST_METHOD,
    headers: { Host: url.host }, signal,
  }, (response) => {
    const status = response.statusCode;
    const location = response.headers.location;
    response.destroy();
    if (status === undefined) reject(new HttpNetworkError(new Error("Missing HTTP status.")));
    else resolve({ status, location });
  });
  request.on("error", (error) => { reject(new HttpNetworkError(error)); });
  request.end();
});
