import { ArnFormat, CfnParameter, Stack } from "aws-cdk-lib";
import { CfnBudget } from "aws-cdk-lib/aws-budgets";
import { PolicyStatement, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { Key } from "aws-cdk-lib/aws-kms";
import { Topic } from "aws-cdk-lib/aws-sns";
import { EmailSubscription } from "aws-cdk-lib/aws-sns-subscriptions";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import { ALERT_EMAIL_PATTERN } from "../../config/index.ts";

export class BudgetStack extends Stack {
  readonly alarmTopic: Topic;

  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, props);
    const email = new CfnParameter(this, "AlertEmail", {
      type: "String",
      noEcho: true,
      allowedPattern: ALERT_EMAIL_PATTERN,
    });
    const alarmKey = new Key(this, "AlarmTopicKey", { enableKeyRotation: true });
    alarmKey.addToResourcePolicy(new PolicyStatement({
      principals: [new ServicePrincipal("cloudwatch.amazonaws.com")],
      actions: ["kms:Decrypt", "kms:GenerateDataKey*"],
      resources: ["*"],
    }));
    this.alarmTopic = new Topic(this, "AlarmNotifications", { masterKey: alarmKey });
    this.alarmTopic.addSubscription(new EmailSubscription(email.valueAsString));
    this.alarmTopic.addToResourcePolicy(new PolicyStatement({
      principals: [new ServicePrincipal("cloudwatch.amazonaws.com")],
      actions: ["sns:Publish"],
      resources: [this.alarmTopic.topicArn],
      conditions: {
        StringEquals: { "aws:SourceAccount": this.account },
        ArnEquals: { "aws:SourceArn": this.formatArn({
          service: "cloudwatch", resource: "alarm", resourceName: `${props.configuration.functionName}-errors`,
          arnFormat: ArnFormat.COLON_RESOURCE_NAME,
        }) },
      },
    }));
    new CfnBudget(this, "AccountBudget", {
      budget: {
        budgetName: `${props.configuration.project}-${props.configuration.environment}-account-alert`,
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: { amount: props.configuration.security.monthlyBudgetUsd, unit: "USD" },
      },
      notificationsWithSubscribers: [{
        notification: {
          notificationType: "ACTUAL",
          comparisonOperator: "GREATER_THAN",
          threshold: props.configuration.security.budgetAlertThresholdPercent,
          thresholdType: "PERCENTAGE",
        },
        subscribers: [{ subscriptionType: "EMAIL", address: email.valueAsString }],
      }],
    });
  }
}
