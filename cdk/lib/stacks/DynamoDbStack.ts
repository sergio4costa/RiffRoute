import { RemovalPolicy, Stack } from "aws-cdk-lib";
import { AttributeType, BillingMode, Table } from "aws-cdk-lib/aws-dynamodb";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import { LOCATION_QUOTA_TTL_ATTRIBUTE, TOUR_TABLE_KEY } from "../../config/index.ts";

export class DynamoDbStack extends Stack {
  readonly tours: Table;

  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, { ...props, terminationProtection: true });
    this.tours = new Table(this, "Tours", {
      partitionKey: { name: TOUR_TABLE_KEY.scope, type: AttributeType.STRING },
      sortKey: { name: TOUR_TABLE_KEY.id, type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: LOCATION_QUOTA_TTL_ATTRIBUTE,
      deletionProtection: true,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: true,
        recoveryPeriodInDays: props.configuration.database.recoveryPeriodInDays,
      },
      removalPolicy: RemovalPolicy.RETAIN,
    });
  }
}
