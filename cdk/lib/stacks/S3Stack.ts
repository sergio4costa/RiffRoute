import { CfnOutput, Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import { BlockPublicAccess, Bucket, BucketEncryption, ObjectOwnership } from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import { ASSETS_BUCKET_OUTPUT } from "../../config/index.ts";

export class S3Stack extends Stack {
  readonly assetsBucket: Bucket;
  readonly accessLogsBucket: Bucket;

  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, props);
    this.assetsBucket = new Bucket(this, "StaticAssets", {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    this.accessLogsBucket = new Bucket(this, "CloudFrontAccessLogs", {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: ObjectOwnership.OBJECT_WRITER,
      lifecycleRules: [{
        expiration: Duration.days(props.configuration.accessLogsExpirationDays),
      }],
      removalPolicy: RemovalPolicy.DESTROY,
    });
    new CfnOutput(this, ASSETS_BUCKET_OUTPUT, { value: this.assetsBucket.bucketName });
  }
}
