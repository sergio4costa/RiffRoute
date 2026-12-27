import { BlockList, isIPv4, isIPv6 } from "node:net";
import { z } from "zod";
import {
  WEBSITE_GLOBAL_IPV6_SUBNET, WEBSITE_HTTP_PORT, WEBSITE_HTTP_PROTOCOL, WEBSITE_HTTPS_PORT,
  WEBSITE_HTTPS_PROTOCOL, WEBSITE_IPV6_FAMILY, WEBSITE_MAX_URL_LENGTH, WEBSITE_PRIVATE_IPV4_SUBNETS, WEBSITE_PRIVATE_IPV6_SUBNETS,
} from "@/constants";

const privateAddresses = new BlockList();
const globalAddresses = new BlockList();
for (const [address, prefix] of WEBSITE_PRIVATE_IPV4_SUBNETS) privateAddresses.addSubnet(address, prefix);
for (const [address, prefix] of WEBSITE_PRIVATE_IPV6_SUBNETS) privateAddresses.addSubnet(address, prefix, WEBSITE_IPV6_FAMILY);
globalAddresses.addSubnet(...WEBSITE_GLOBAL_IPV6_SUBNET, WEBSITE_IPV6_FAMILY);
const websiteUrlSchema = z.url().max(WEBSITE_MAX_URL_LENGTH);

export class UnsafeWebsiteError extends Error {}

export const isPublicWebsiteAddress = (address: string): boolean => {
  if (isIPv4(address)) return !privateAddresses.check(address);
  return isIPv6(address) && globalAddresses.check(address, WEBSITE_IPV6_FAMILY) && !privateAddresses.check(address, WEBSITE_IPV6_FAMILY);
};

export const parseWebsiteUrl = (value: string): URL => {
  const parsed = websiteUrlSchema.safeParse(value);
  if (!parsed.success) throw new UnsafeWebsiteError("Invalid website URL.");
  const url = new URL(parsed.data);
  const http = url.protocol === WEBSITE_HTTP_PROTOCOL;
  if ((!http && url.protocol !== WEBSITE_HTTPS_PROTOCOL) || url.username !== "" || url.password !== ""
    || (url.port !== "" && url.port !== (http ? WEBSITE_HTTP_PORT : WEBSITE_HTTPS_PORT))) {
    throw new UnsafeWebsiteError("Unsupported website URL.");
  }
  return url;
};
