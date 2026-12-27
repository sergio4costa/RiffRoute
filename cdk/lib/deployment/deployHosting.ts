import { z } from "zod";
import {
  ASSETS_BUCKET_OUTPUT, BUCKET_NAME_PATTERN, CATALOG_PREFIX, CERTIFICATE_ARN_OUTPUT, CERTIFICATE_ARN_PATTERN,
  CLOUDFRONT_REGION, STACK_DOMAIN, STATIC_ASSETS_PREFIX,
  WAF_ENFORCING_MODE, WAF_RULE_MODE_PARAMETER, configuration,
} from "../../config/index.ts";

interface DeploymentOptions {
  readonly staticAssetsDirectory: string;
  readonly catalogDirectory: string;
  readonly run: (command: string, args: readonly string[]) => void;
  readonly read: (command: string, args: readonly string[]) => string;
}

export const deployHosting = ({ run, read, staticAssetsDirectory, catalogDirectory }: DeploymentOptions): void => {
  const config = configuration;
  const storageStack = `${config.project}${STACK_DOMAIN.storage}-${config.environment}`;
  const certificateStack = `${config.project}${STACK_DOMAIN.certificate}-${config.environment}`;
  const certificateArn = z.string().regex(new RegExp(CERTIFICATE_ARN_PATTERN)).parse(read("aws", [
    "cloudformation", "describe-stacks", "--stack-name", certificateStack,
    "--query", `Stacks[0].Outputs[?OutputKey=='${CERTIFICATE_ARN_OUTPUT}'].OutputValue | [0]`,
    "--output", "text", "--no-cli-pager", "--profile", config.awsProfile, "--region", CLOUDFRONT_REGION,
  ]).trim());
  const awsOptions = ["--profile", config.awsProfile, "--region", config.region];
  const ruleMode = read("aws", [
    "cloudformation", "describe-stacks",
    "--stack-name", `${config.project}${STACK_DOMAIN.security}-${config.environment}`,
    "--query", `Stacks[0].Parameters[?ParameterKey=='${WAF_RULE_MODE_PARAMETER}'].ParameterValue | [0]`,
    "--output", "text", "--no-cli-pager",
    "--profile", config.awsProfile, "--region", CLOUDFRONT_REGION,
  ]).trim();
  z.literal(WAF_ENFORCING_MODE, { error: "The public API rate limit must be active before deployment." })
    .parse(ruleMode);
  run("cdk", ["deploy", `${config.project}${STACK_DOMAIN.security}-${config.environment}`,
    "--exclusively", "--require-approval", "broadening"]);
  run("cdk", ["deploy", storageStack, "--exclusively", "--require-approval", "broadening"]);
  const bucketName = z.string().regex(BUCKET_NAME_PATTERN).parse(read("aws", [
    "cloudformation", "describe-stacks", "--stack-name", storageStack,
    "--query", `Stacks[0].Outputs[?OutputKey=='${ASSETS_BUCKET_OUTPUT}'].OutputValue | [0]`,
    "--output", "text", "--no-cli-pager", ...awsOptions,
  ]).trim());
  run("aws", [
    "s3", "sync", staticAssetsDirectory,
    `s3://${bucketName}/${STATIC_ASSETS_PREFIX}`,
    "--cache-control", `public,max-age=${config.hosting.assetsCacheMaxAgeSeconds},immutable`, ...awsOptions,
  ]);
  run("aws", [
    "s3", "sync", catalogDirectory, `s3://${bucketName}/${CATALOG_PREFIX}`,
    "--cache-control", `public,max-age=0,s-maxage=${config.hosting.catalogCacheMaxAgeSeconds}`, ...awsOptions,
  ]);
  run("cdk", ["deploy", "--all", "--require-approval", "broadening",
    "--parameters", `${config.project}CloudFront-${config.environment}:${CERTIFICATE_ARN_OUTPUT}=${certificateArn}`]);
};
