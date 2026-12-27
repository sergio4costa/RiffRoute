import {
  ArnFormat, CfnCondition, CfnOutput, CfnParameter,
  Fn, RemovalPolicy, Stack,
} from "aws-cdk-lib";
import { PolicyStatement, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { Key } from "aws-cdk-lib/aws-kms";
import { LogGroup } from "aws-cdk-lib/aws-logs";
import { CfnLoggingConfiguration, CfnWebACL } from "aws-cdk-lib/aws-wafv2";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import {
  ITINERARY_API_PATH, LOGIN_API_PATH, TOURS_API_PATH, TOUR_API_RATE_LIMIT_NAME,
  VENUE_WEBSITES_API_PATH, WAF_DISABLED_MODE, WAF_ENFORCING_MODE, WAF_LOG_KEY_ACTIONS, WAF_RULE_MODE_PARAMETER, WAF_RULE_MODES,
  WEBSITE_RATE_RULE_PRIORITY,
} from "../../config/index.ts";
import { cloudFrontRegionStackProps } from "./cloudFrontRegionStackProps.ts";

export class SecurityStack extends Stack {
  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, cloudFrontRegionStackProps(props));
    const config = props.configuration;
    const mode = new CfnParameter(this, WAF_RULE_MODE_PARAMETER, {
      type: "String",
      allowedValues: WAF_RULE_MODES,
      default: WAF_ENFORCING_MODE,
    });
    const enabled = new CfnCondition(this, "RuleEnabled", {
      expression: Fn.conditionNot(Fn.conditionEquals(mode.valueAsString, WAF_DISABLED_MODE)),
    });
    const enforcing = new CfnCondition(this, "RuleEnforcing", {
      expression: Fn.conditionEquals(mode.valueAsString, WAF_ENFORCING_MODE),
    });
    const acl = new CfnWebACL(this, "WebAcl", {
      name: `${config.project}-${config.environment}`,
      scope: "CLOUDFRONT",
      defaultAction: { allow: {} },
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        sampledRequestsEnabled: false,
        metricName: `${config.project}-${config.environment}`,
      },
      rules: Fn.conditionIf(enabled.logicalId, [{
        Name: TOUR_API_RATE_LIMIT_NAME,
        Priority: 0,
        Action: Fn.conditionIf(enforcing.logicalId, { Block: {} }, { Count: {} }),
        Statement: {
          RateBasedStatement: {
            AggregateKeyType: "IP",
            Limit: config.security.apiRequestLimit,
            EvaluationWindowSec: config.security.evaluationWindowSeconds,
            ScopeDownStatement: {
              OrStatement: { Statements: [TOURS_API_PATH, ITINERARY_API_PATH, VENUE_WEBSITES_API_PATH].map((path) => ({
                ByteMatchStatement: {
                  FieldToMatch: { UriPath: {} },
                  PositionalConstraint: "EXACTLY",
                  SearchString: path,
                  TextTransformations: [{ Priority: 0, Type: "URL_DECODE" }, { Priority: 1, Type: "LOWERCASE" }],
                },
              })) },
            },
          },
        },
        VisibilityConfig: {
          CloudWatchMetricsEnabled: true,
          SampledRequestsEnabled: false,
          MetricName: TOUR_API_RATE_LIMIT_NAME,
        },
      }, {
        Name: "LoginRateLimit",
        Priority: 1,
        Action: { Block: {} },
        Statement: { RateBasedStatement: {
          AggregateKeyType: "IP",
          Limit: config.security.loginRequestLimit,
          EvaluationWindowSec: config.security.evaluationWindowSeconds,
          ScopeDownStatement: { ByteMatchStatement: {
            FieldToMatch: { UriPath: {} },
            PositionalConstraint: "EXACTLY",
            SearchString: LOGIN_API_PATH,
            TextTransformations: [{ Priority: 0, Type: "URL_DECODE" }, { Priority: 1, Type: "LOWERCASE" }],
          } },
        } },
        VisibilityConfig: {
          CloudWatchMetricsEnabled: true,
          SampledRequestsEnabled: false,
          MetricName: "LoginRateLimit",
        },
      }, {
        Name: "WebsiteRateLimitObservation",
        Priority: WEBSITE_RATE_RULE_PRIORITY,
        Action: { Count: {} },
        Statement: { RateBasedStatement: {
          AggregateKeyType: "IP",
          Limit: config.security.websiteRequestLimit,
          EvaluationWindowSec: config.security.evaluationWindowSeconds,
          ScopeDownStatement: { ByteMatchStatement: {
            FieldToMatch: { UriPath: {} },
            PositionalConstraint: "EXACTLY",
            SearchString: VENUE_WEBSITES_API_PATH,
            TextTransformations: [{ Priority: 0, Type: "URL_DECODE" }, { Priority: 1, Type: "LOWERCASE" }],
          } },
        } },
        VisibilityConfig: {
          CloudWatchMetricsEnabled: true,
          SampledRequestsEnabled: false,
          MetricName: "WebsiteRateLimitObservation",
        },
      }], []),
    });
    const logGroupName = `aws-waf-logs-${config.project.toLowerCase()}-${config.environment}`;
    const logArn = this.formatArn({
      service: "logs",
      resource: "log-group",
      resourceName: logGroupName,
      arnFormat: ArnFormat.COLON_RESOURCE_NAME,
    });
    const key = new Key(this, "LogKey", { enableKeyRotation: true });
    key.addToResourcePolicy(new PolicyStatement({
      principals: [new ServicePrincipal(`logs.${this.region}.amazonaws.com`)],
      actions: WAF_LOG_KEY_ACTIONS,
      resources: ["*"],
      conditions: { ArnEquals: { "kms:EncryptionContext:aws:logs:arn": logArn } },
    }));
    const logs = new LogGroup(this, "Logs", {
      logGroupName,
      encryptionKey: key,
      retention: config.logRetentionDays,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new CfnLoggingConfiguration(this, "Logging", {
      resourceArn: acl.attrArn,
      logDestinationConfigs: [logArn],
      redactedFields: [
        { singleHeader: { Name: "authorization" } },
        { singleHeader: { Name: "cookie" } },
      ],
    }).node.addDependency(logs);
    new CfnOutput(this, "WebAclArn", { value: acl.attrArn });
  }
}
