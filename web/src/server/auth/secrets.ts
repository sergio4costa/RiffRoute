import "server-only";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { z } from "zod";
import { AUTH_SECRET_CACHE_MS } from "@/constants";
import { getAuthConfiguration } from "../configuration";

const cache = new Map<string, { value: string; expiresAt: number }>();
let client: SecretsManagerClient | undefined;

export const getAuthSecrets = getAuthConfiguration;

export const readAuthSecret = async (arn: string, region: string, minimumLength: number): Promise<string> => {
  const schema = z.string().min(minimumLength);
  const cached = cache.get(arn);
  if (cached && cached.expiresAt > Date.now()) return schema.parse(cached.value);
  client ??= new SecretsManagerClient({ region });
  const result = await client.send(new GetSecretValueCommand({ SecretId: arn }));
  const value = schema.parse(result.SecretString);
  cache.set(arn, { value, expiresAt: Date.now() + AUTH_SECRET_CACHE_MS });
  return value;
};
