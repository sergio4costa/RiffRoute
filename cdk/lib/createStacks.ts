import { Tags, type App, type Environment } from "aws-cdk-lib";
import { STACK_DOMAIN, type Configuration } from "../config/index.ts";
import {
  AuthStack, BudgetStack, CertificateStack, CloudFrontStack, DynamoDbStack, LambdaStack, MonitoringStack, S3Stack, SecurityStack,
} from "./stacks/index.ts";

export const createStacks = (
  app: App,
  configuration: Configuration,
  env: Environment,
  codePath: string,
) => {
  Tags.of(app).add("Project", configuration.project);
  Tags.of(app).add("Environment", configuration.environment);
  Tags.of(app).add("Owner", configuration.owner);
  const props = { configuration, env, analyticsReporting: false };
  const prefix = configuration.project;
  const suffix = configuration.environment;
  const security = new SecurityStack(app, `${prefix}${STACK_DOMAIN.security}-${suffix}`, props);
  const certificate = new CertificateStack(app, `${prefix}${STACK_DOMAIN.certificate}-${suffix}`, props);
  const budget = new BudgetStack(app, `${prefix}Budget-${suffix}`, props);
  const storage = new S3Stack(app, `${prefix}${STACK_DOMAIN.storage}-${suffix}`, props);
  const monitoring = new MonitoringStack(app, `${prefix}Monitoring-${suffix}`, { ...props, alarmTopic: budget.alarmTopic });
  const database = new DynamoDbStack(app, `${prefix}DynamoDB-${suffix}`, props);
  const auth = new AuthStack(app, `${prefix}Auth-${suffix}`, props);
  const lambda = new LambdaStack(app, `${prefix}Lambda-${suffix}`, {
    ...props, codePath, logGroup: monitoring.applicationLogs, toursTable: database.tours,
    password: auth.password, sessionKey: auth.sessionKey,
  });
  const cloudFront = new CloudFrontStack(app, `${prefix}CloudFront-${suffix}`, {
    ...props,
    functionUrl: lambda.functionUrl,
    assetsBucket: storage.assetsBucket,
    accessLogsBucket: storage.accessLogsBucket,
  });
  return { storage, monitoring, database, auth, lambda, cloudFront, security, certificate, budget };
};
