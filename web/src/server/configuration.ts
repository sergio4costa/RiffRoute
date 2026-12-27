import "server-only";
import { z } from "zod";
import { LOG_LEVELS } from "@/constants";

const authSchema = z.strictObject({
  region: z.string().min(1),
  passwordArn: z.string().min(1),
  sessionArn: z.string().min(1),
});
const repositorySchema = z.strictObject({ tableName: z.string().min(1), region: z.string().min(1) });
const quotaSchema = z.strictObject({ dailyLimit: z.coerce.number().int().positive() });
const loggingSchema = z.strictObject({ level: z.enum(LOG_LEVELS) });

export const getAuthConfiguration = () => authSchema.parse({
  region: process.env.AWS_REGION,
  passwordArn: process.env.AUTH_PASSWORD_SECRET_ARN,
  sessionArn: process.env.AUTH_SESSION_SECRET_ARN,
});

export const getRepositoryConfiguration = () => repositorySchema.parse({
  tableName: process.env.TOURS_TABLE_NAME,
  region: process.env.AWS_REGION,
});

export const getQuotaConfiguration = () => quotaSchema.parse({ dailyLimit: process.env.DAILY_LOCATION_CALL_LIMIT });
export const getLoggingConfiguration = () => loggingSchema.parse({ level: process.env.LOG_LEVEL });

export const isProduction = () => process.env.NODE_ENV === "production";

export const validateRuntimeConfiguration = (): void => {
  getAuthConfiguration();
  getRepositoryConfiguration();
  getQuotaConfiguration();
  getLoggingConfiguration();
};
