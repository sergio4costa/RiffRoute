import { Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import { Alarm, Metric, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { LogGroup } from "aws-cdk-lib/aws-logs";
import type { ITopic } from "aws-cdk-lib/aws-sns";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";

interface MonitoringStackProps extends HostingStackProps {
  readonly alarmTopic: ITopic;
}

export class MonitoringStack extends Stack {
  readonly applicationLogs: LogGroup;

  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);
    const config = props.configuration;
    this.applicationLogs = new LogGroup(this, "ApplicationLogs", {
      logGroupName: config.logGroupName,
      retention: config.logRetentionDays,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const alarm = config.alarms.errors;
    const errorAlarm = new Alarm(this, "LambdaErrors", {
      alarmName: `${config.functionName}-errors`,
      alarmDescription: "Inspect application logs when the web function reports errors.",
      metric: new Metric({
        namespace: "AWS/Lambda",
        metricName: "Errors",
        dimensionsMap: { FunctionName: config.functionName },
        statistic: "Sum",
        period: Duration.minutes(alarm.periodMinutes),
      }),
      threshold: alarm.threshold,
      evaluationPeriods: alarm.evaluationPeriods,
      treatMissingData: TreatMissingData.NOT_BREACHING,
    });
    errorAlarm.addAlarmAction(new SnsAction(props.alarmTopic));
  }
}
