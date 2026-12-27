import { z } from "zod";
import project from "./project.json" with { type: "json" };
import defaults from "./lambda/defaults.json" with { type: "json" };
import web from "./lambda/web.json" with { type: "json" };
import alarms from "./alarms/lambda.json" with { type: "json" };
import security from "./security.json" with { type: "json" };
import cliSettings from "../cdk.json" with { type: "json" };
import hosting from "./hosting.json" with { type: "json" };
import database from "./database.json" with { type: "json" };
import {
  APPROVED_AWS_PROFILE, APPROVED_ENVIRONMENT, APPROVED_PRICE_CLASS, APPROVED_REGION,
  AWS_ACCOUNT_PATTERN, BOOTSTRAP_QUALIFIER_PATTERN, LAMBDA_ALIAS_NAME, LAMBDA_ARCHITECTURE,
  LAMBDA_EPHEMERAL_STORAGE_MIB, LAMBDA_MEMORY_MIB, LAMBDA_RUNTIME, LOG_RETENTION_DAYS,
  MAX_ACCESS_LOG_RETENTION_DAYS, MAX_BUDGET_THRESHOLD_PERCENT, MAX_DATABASE_RECOVERY_DAYS, MAX_LAMBDA_TIMEOUT_SECONDS,
  MAX_ORIGIN_CONNECTION_ATTEMPTS, MIN_ORIGIN_CONNECTION_ATTEMPTS,
  MIN_WAF_REQUEST_LIMIT, PROJECT_NAME_PATTERN, PROVISIONED_CONCURRENCY, WAF_EVALUATION_WINDOWS_SECONDS,
} from "./constants.ts";

const projectSchema = z.strictObject({
  project: z.string().regex(PROJECT_NAME_PATTERN),
  environment: z.literal(APPROVED_ENVIRONMENT),
  owner: z.string().min(1),
  region: z.literal(APPROVED_REGION),
  logRetentionDays: z.literal(LOG_RETENTION_DAYS),
  accessLogsExpirationDays: z.number().int().min(1).max(MAX_ACCESS_LOG_RETENTION_DAYS),
  priceClass: z.literal(APPROVED_PRICE_CLASS),
});

const lambdaSchema = z.strictObject({
  memorySize: z.number().int().min(LAMBDA_MEMORY_MIB.min).max(LAMBDA_MEMORY_MIB.max),
  timeout: z.number().int().min(1).max(MAX_LAMBDA_TIMEOUT_SECONDS),
  provisionedConcurrentExecutions: z.literal(PROVISIONED_CONCURRENCY),
  aliasName: z.literal(LAMBDA_ALIAS_NAME),
  ephemeralStorageSize: z.literal(LAMBDA_EPHEMERAL_STORAGE_MIB),
  runtime: z.literal(LAMBDA_RUNTIME),
  architecture: z.literal(LAMBDA_ARCHITECTURE),
  adapterLayerAccount: z.string().regex(AWS_ACCOUNT_PATTERN),
  adapterLayerVersion: z.number().int().positive(),
  environment: z.record(z.string(), z.string()),
});

const alarmsSchema = z.strictObject({
  errors: z.strictObject({
    threshold: z.number().int().positive(),
    evaluationPeriods: z.number().int().positive(),
    periodMinutes: z.number().int().positive(),
  }),
});

const securitySchema = z.strictObject({
  apiRequestLimit: z.number().int().min(MIN_WAF_REQUEST_LIMIT),
  loginRequestLimit: z.number().int().min(MIN_WAF_REQUEST_LIMIT),
  websiteRequestLimit: z.number().int().min(MIN_WAF_REQUEST_LIMIT),
  evaluationWindowSeconds: z.literal(WAF_EVALUATION_WINDOWS_SECONDS),
  monthlyBudgetUsd: z.number().positive(),
  budgetAlertThresholdPercent: z.number().positive().max(MAX_BUDGET_THRESHOLD_PERCENT),
});

const hostingSchema = z.strictObject({
  domainName: z.hostname(),
  originConnectionAttempts: z.number().int().min(MIN_ORIGIN_CONNECTION_ATTEMPTS).max(MAX_ORIGIN_CONNECTION_ATTEMPTS),
  errorCacheTtlSeconds: z.number().int().nonnegative(),
  accessLogPrefix: z.string().min(1),
  assetsCacheMaxAgeSeconds: z.number().int().positive(),
  catalogCacheMaxAgeSeconds: z.number().int().positive(),
});
const databaseSchema = z.strictObject({
  recoveryPeriodInDays: z.number().int().min(1).max(MAX_DATABASE_RECOVERY_DAYS),
});

export const parseConfiguration = (
  projectInput: unknown,
  defaultsInput: unknown,
  webInput: unknown,
  alarmsInput: unknown,
) => {
  const projectConfig = projectSchema.parse(projectInput);
  const defaultConfig = lambdaSchema.parse(defaultsInput);
  const webConfig = lambdaSchema.partial().parse(webInput);
  const lambdaConfig = lambdaSchema.parse({
    ...defaultConfig,
    ...webConfig,
    environment: { ...defaultConfig.environment, ...webConfig.environment },
  });
  const functionName = `${projectConfig.project.toLowerCase()}-web-${projectConfig.environment}`;

  return {
    ...projectConfig,
    awsProfile: z.literal(APPROVED_AWS_PROFILE).parse(cliSettings.profile),
    bootstrapQualifier: z.string().regex(BOOTSTRAP_QUALIFIER_PATTERN)
      .parse(cliSettings.context["@aws-cdk/core:bootstrapQualifier"]),
    lambda: lambdaConfig,
    alarms: alarmsSchema.parse(alarmsInput),
    security: securitySchema.parse(security),
    hosting: hostingSchema.parse(hosting),
    database: databaseSchema.parse(database),
    functionName,
    logGroupName: `/aws/lambda/${functionName}`,
  };
};

export const parseDeploymentEnvironment = (environment: unknown) => {
  const { CDK_DEFAULT_ACCOUNT } = z.object({
    CDK_DEFAULT_ACCOUNT: z.string().regex(AWS_ACCOUNT_PATTERN),
  }).parse(environment);
  return { account: CDK_DEFAULT_ACCOUNT, region: configuration.region };
};

export const configuration = parseConfiguration(project, defaults, web, alarms);
export type Configuration = typeof configuration;
