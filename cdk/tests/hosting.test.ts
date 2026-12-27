import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { App } from "aws-cdk-lib";
import { Capture, Match, Template } from "aws-cdk-lib/assertions";
import { CachePolicy } from "aws-cdk-lib/aws-cloudfront";
import { configuration } from "../config/index.ts";
import { createStacks } from "../lib/index.ts";

describe("Minimal hosting infrastructure", () => {
  const directory = mkdtempSync(join(tmpdir(), "riffroute-infrastructure-"));
  const codePath = join(directory, "code");
  const app = new App({ outdir: join(directory, "assembly") });
  mkdirSync(codePath);
  writeFileSync(join(codePath, "run.sh"), "#!/bin/sh\n");
  const stacks = createStacks(
    app, configuration, { account: "123456789012", region: "us-west-2" }, codePath,
  );
  const templates = {
    storage: Template.fromStack(stacks.storage),
    monitoring: Template.fromStack(stacks.monitoring),
    database: Template.fromStack(stacks.database),
    auth: Template.fromStack(stacks.auth),
    lambda: Template.fromStack(stacks.lambda),
    cloudFront: Template.fromStack(stacks.cloudFront),
    security: Template.fromStack(stacks.security),
    certificate: Template.fromStack(stacks.certificate),
    budget: Template.fromStack(stacks.budget),
  };

  afterAll(() => rmSync(directory, { recursive: true, force: true }));

  it("synthesizes separately scoped stacks without dependency cycles", () => {
    expect(app.synth().stacks).toHaveLength(9);
    templates.storage.resourceCountIs("AWS::S3::Bucket", 2);
    templates.storage.resourceCountIs("AWS::Lambda::Function", 0);
    templates.monitoring.resourceCountIs("AWS::Logs::LogGroup", 1);
    templates.monitoring.resourceCountIs("AWS::Lambda::Function", 0);
    templates.lambda.resourceCountIs("AWS::Lambda::Function", 1);
    templates.lambda.resourceCountIs("AWS::S3::Bucket", 0);
    templates.cloudFront.resourceCountIs("AWS::CloudFront::Distribution", 1);
    templates.cloudFront.resourceCountIs("AWS::Lambda::Function", 0);
  });

  it("requests a DNS-validated certificate in us-east-1 and attaches it to the custom domain", () => {
    expect(stacks.certificate.region).toBe("us-east-1");
    templates.certificate.hasResourceProperties("AWS::CertificateManager::Certificate", {
      DomainName: "valid.sergioacosta.me",
      ValidationMethod: "DNS",
    });
    templates.cloudFront.hasParameter("CertificateArn", { Type: "String" });
    templates.cloudFront.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        Aliases: ["valid.sergioacosta.me"],
        ViewerCertificate: {
          AcmCertificateArn: { Ref: "CertificateArn" },
          MinimumProtocolVersion: "TLSv1.2_2025",
          SslSupportMethod: "sni-only",
        },
      }),
    });
  });

  it("configures a staged rate limit and encrypted, redacted WAF logs", () => {
    templates.security.hasParameter("RuleMode", {
      AllowedValues: ["off", "count", "block"],
      Default: "block",
    });
    templates.security.hasResourceProperties("AWS::WAFv2::WebACL", {
      Scope: "CLOUDFRONT",
      DefaultAction: { Allow: {} },
      Rules: {
        "Fn::If": [
          "RuleEnabled",
          [Match.objectLike({
            Action: { "Fn::If": ["RuleEnforcing", { Block: {} }, { Count: {} }] },
            Statement: { RateBasedStatement: Match.objectLike({
              AggregateKeyType: "IP",
              Limit: 100,
              EvaluationWindowSec: 300,
            }) },
          }), Match.objectLike({
            Action: { Block: {} },
            Statement: { RateBasedStatement: Match.objectLike({
              AggregateKeyType: "IP",
              Limit: 10,
              EvaluationWindowSec: 300,
            }) },
            VisibilityConfig: Match.objectLike({ SampledRequestsEnabled: false }),
          }), Match.objectLike({
            Action: { Count: {} },
            Statement: { RateBasedStatement: Match.objectLike({
              AggregateKeyType: "IP",
              Limit: 50,
              EvaluationWindowSec: 300,
              ScopeDownStatement: { ByteMatchStatement: Match.objectLike({ SearchString: "/api/venues/websites" }) },
            }) },
          })],
          [],
        ],
      },
    });

    templates.security.hasResourceProperties("AWS::Logs::LogGroup", {
      KmsKeyId: Match.anyValue(),
      RetentionInDays: 30,
    });
    templates.security.hasResourceProperties("AWS::WAFv2::LoggingConfiguration", {
      RedactedFields: [
        { SingleHeader: { Name: "authorization" } },
        { SingleHeader: { Name: "cookie" } },
      ],
    });
    templates.cloudFront.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({ WebACLId: { Ref: "WebAclArn" } }),
    });
  });

  it("generates separate retained secrets for the shared password and session cookies", () => {
    templates.auth.resourceCountIs("AWS::SecretsManager::Secret", 2);
    for (const passwordLength of [40, 64]) {
      templates.auth.hasResource("AWS::SecretsManager::Secret", {
        DeletionPolicy: "Retain",
        UpdateReplacePolicy: "Retain",
        Properties: Match.objectLike({
          GenerateSecretString: { PasswordLength: passwordLength, ExcludePunctuation: true },
        }),
      });
    }
    templates.lambda.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({
        AUTH_PASSWORD_SECRET_ARN: Match.anyValue(),
        AUTH_SESSION_SECRET_ARN: Match.anyValue(),
      }) },
    });
  });

  it("alerts the supplied recipient when account spending exceeds ten dollars", () => {
    templates.budget.hasParameter("AlertEmail", { NoEcho: true });
    templates.budget.hasResourceProperties("AWS::Budgets::Budget", {
      Budget: Match.objectLike({
        BudgetLimit: { Amount: 10, Unit: "USD" },
        BudgetType: "COST",
        TimeUnit: "MONTHLY",
      }),
      NotificationsWithSubscribers: [{
        Notification: Match.objectLike({
          ComparisonOperator: "GREATER_THAN",
          Threshold: 100,
          ThresholdType: "PERCENTAGE",
        }),
        Subscribers: [{ Address: { Ref: "AlertEmail" }, SubscriptionType: "EMAIL" }],
      }],
    });
    templates.budget.hasResourceProperties("AWS::SNS::Topic", { KmsMasterKeyId: Match.anyValue() });
    templates.budget.hasResourceProperties("AWS::SNS::Subscription", {
      Endpoint: { Ref: "AlertEmail" }, Protocol: "email",
    });
    templates.budget.hasResourceProperties("AWS::KMS::Key", {
      KeyPolicy: Match.objectLike({ Statement: Match.arrayWith([Match.objectLike({
        Principal: { Service: "cloudwatch.amazonaws.com" }, Action: ["kms:Decrypt", "kms:GenerateDataKey*"],
      })]) }),
    });
  });

  it("keeps one preinitialized environment while allowing on-demand spillover", () => {
    templates.lambda.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs26.x",
      Architectures: ["arm64"],
      MemorySize: 512,
      Timeout: 30,
      ReservedConcurrentExecutions: Match.absent(),
      EphemeralStorage: { Size: 512 },
      Handler: "run.sh",
      Environment: { Variables: Match.objectLike({
        AWS_LAMBDA_EXEC_WRAPPER: "/opt/bootstrap",
        AWS_LWA_INVOKE_MODE: "response_stream",
        AWS_LWA_ERROR_STATUS_CODES: "500-599",
      }) },
      Layers: [{
        "Fn::Join": ["", [
          "arn:", { Ref: "AWS::Partition" },
          ":lambda:us-west-2:753240598075:layer:LambdaAdapterLayerArm64:30",
        ]],
      }],
    });
    const publishedVersion = new Capture();
    templates.lambda.resourceCountIs("AWS::Lambda::Version", 1);
    templates.lambda.hasResource("AWS::Lambda::Version", {
      DeletionPolicy: "Delete",
      UpdateReplacePolicy: "Delete",
    });
    templates.lambda.resourceCountIs("AWS::Lambda::Alias", 1);
    templates.lambda.hasResourceProperties("AWS::Lambda::Alias", {
      Name: "live",
      FunctionVersion: { "Fn::GetAtt": [publishedVersion, "Version"] },
      ProvisionedConcurrencyConfig: { ProvisionedConcurrentExecutions: 1 },
    });
    expect(Object.keys(templates.lambda.findResources("AWS::Lambda::Version")))
      .toContain(publishedVersion.asString());
    templates.lambda.resourceCountIs("AWS::ApplicationAutoScaling::ScalableTarget", 0);
  });

  it("keeps the function URL IAM-authenticated and grants only its distribution access", () => {
    const functionArn: unknown = stacks.cloudFront.resolve(stacks.lambda.functionUrl.functionArn);
    templates.lambda.hasResourceProperties("AWS::Lambda::Url", {
      AuthType: "AWS_IAM",
      InvokeMode: "RESPONSE_STREAM",
      Qualifier: "live",
    });
    templates.cloudFront.hasResourceProperties("AWS::CloudFront::OriginAccessControl", {
      OriginAccessControlConfig: Match.objectLike({
        OriginAccessControlOriginType: "lambda",
        SigningBehavior: "always",
        SigningProtocol: "sigv4",
      }),
    });
    templates.cloudFront.resourceCountIs("AWS::Lambda::Permission", 2);
    templates.cloudFront.hasResourceProperties("AWS::Lambda::Permission", {
      Action: "lambda:InvokeFunctionUrl",
      FunctionName: functionArn,
      Principal: "cloudfront.amazonaws.com",
      SourceArn: Match.anyValue(),
    });
    templates.cloudFront.hasResourceProperties("AWS::Lambda::Permission", {
      Action: "lambda:InvokeFunction",
      FunctionName: functionArn,
      Principal: "cloudfront.amazonaws.com",
      SourceArn: Match.anyValue(),
      InvokedViaFunctionUrl: true,
    });
    templates.cloudFront.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: Match.objectLike({
        Statement: [
          Match.objectLike({
            Action: "s3:GetObject",
            Principal: { Service: "cloudfront.amazonaws.com" },
            Condition: { StringEquals: { "AWS:SourceArn": Match.anyValue(), "AWS:SourceAccount": "123456789012" } },
          }),
          Match.objectLike({
            Effect: "Deny",
            Condition: { Bool: { "aws:SecureTransport": "false" } },
          }),
        ],
      }),
    });
    templates.lambda.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([Match.objectLike({
          Action: ["logs:CreateLogStream", "logs:PutLogEvents"],
          Resource: Match.not("*"),
        })]),
        Version: "2012-10-17",
      },
    });
  });

  it("protects the shared demo tours with on-demand storage and 35-day recovery", () => {
    templates.database.resourceCountIs("AWS::DynamoDB::Table", 1);
    templates.database.hasResource("AWS::DynamoDB::Table", {
      DeletionPolicy: "Retain",
      UpdateReplacePolicy: "Retain",
      Properties: Match.objectLike({
        BillingMode: "PAY_PER_REQUEST",
        DeletionProtectionEnabled: true,
        TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
        PointInTimeRecoverySpecification: {
          PointInTimeRecoveryEnabled: true, RecoveryPeriodInDays: 35,
        },
        KeySchema: [
          { AttributeName: "scope", KeyType: "HASH" },
          { AttributeName: "tourId", KeyType: "RANGE" },
        ],
      }),
    });

    templates.lambda.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([Match.objectLike({
          Action: ["dynamodb:DeleteItem", "dynamodb:PutItem", "dynamodb:Query", "dynamodb:UpdateItem"],
          Resource: Match.not("*"),
        })]),
      }),
    });
    templates.lambda.hasResourceProperties("AWS::Lambda::Function", {
      Environment: { Variables: Match.objectLike({
        TOURS_TABLE_NAME: Match.anyValue(), DAILY_LOCATION_CALL_LIMIT: "500", LOG_LEVEL: "info",
      }) },
    });
  });

  it("limits Location permissions and includes itinerary requests in the public API rate limit", () => {
    templates.lambda.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: Match.objectLike({
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "geo-routes:CalculateRoutes",
            Resource: { "Fn::Join": ["", ["arn:", { Ref: "AWS::Partition" }, ":geo-routes:us-west-2::provider/default"]] },
          }),
          Match.objectLike({
            Action: "geo-places:ReverseGeocode",
            Resource: { "Fn::Join": ["", ["arn:", { Ref: "AWS::Partition" }, ":geo-places:us-west-2::provider/default"]] },
          }),
        ]),
      }),
    });
    templates.security.hasResourceProperties("AWS::WAFv2::WebACL", {
      Rules: { "Fn::If": [
        "RuleEnabled",
        Match.arrayWith([Match.objectLike({ Statement: { RateBasedStatement: Match.objectLike({
          ScopeDownStatement: { OrStatement: { Statements: Match.arrayWith([
            Match.objectLike({ ByteMatchStatement: Match.objectLike({ SearchString: "/api/tours" }) }),
            Match.objectLike({ ByteMatchStatement: Match.objectLike({ SearchString: "/api/tours/itinerary" }) }),
            Match.objectLike({ ByteMatchStatement: Match.objectLike({
              SearchString: "/api/venues/websites",
              TextTransformations: [{ Priority: 0, Type: "URL_DECODE" }, { Priority: 1, Type: "LOWERCASE" }],
            }) }),
          ]) } },
        }) } })]),
        [],
      ] },
    });
  });

  it("expires application and CDN access logs after thirty days", () => {
    templates.monitoring.hasResourceProperties("AWS::Logs::LogGroup", {
      RetentionInDays: 30,
    });
    templates.storage.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true, BlockPublicPolicy: true,
        IgnorePublicAcls: true, RestrictPublicBuckets: true,
      },
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [{
          ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" },
        }],
      },
      LifecycleConfiguration: {
        Rules: [Match.objectLike({ ExpirationInDays: 30, Status: "Enabled" })],
      },
    });
    templates.monitoring.hasResourceProperties("AWS::CloudWatch::Alarm", {
      MetricName: "Errors",
      Namespace: "AWS/Lambda",
      Threshold: 1,
      EvaluationPeriods: 1,
      Period: 300,
      TreatMissingData: "notBreaching",
      AlarmActions: [Match.anyValue()],
    });
  });

  it("serves uncached pages from Lambda and cached immutable assets from S3", () => {
    const lambdaOriginId = new Capture();
    const assetsOriginId = new Capture();
    for (const origin of [
      { Id: assetsOriginId, S3OriginConfig: Match.anyValue() },
      { Id: lambdaOriginId, CustomOriginConfig: Match.anyValue() },
    ]) {
      templates.cloudFront.hasResourceProperties("AWS::CloudFront::Distribution", {
        DistributionConfig: Match.objectLike({
          Origins: Match.arrayWith([Match.objectLike(origin)]),
        }),
      });
    }
    templates.cloudFront.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        PriceClass: "PriceClass_100",
        DefaultCacheBehavior: Match.objectLike({
          TargetOriginId: lambdaOriginId.asString(),
          CachePolicyId: CachePolicy.CACHING_DISABLED.cachePolicyId,
          ViewerProtocolPolicy: "redirect-to-https",
        }),
        CacheBehaviors: [Match.objectLike({
          PathPattern: "/_next/static/*",
          TargetOriginId: assetsOriginId.asString(),
          CachePolicyId: CachePolicy.CACHING_OPTIMIZED.cachePolicyId,
        }), Match.objectLike({
          PathPattern: "/overture/*",
          TargetOriginId: assetsOriginId.asString(),
          CachePolicyId: Match.anyValue(),
        })],
        Logging: Match.objectLike({ IncludeCookies: false, Prefix: "cloudfront/" }),
        CustomErrorResponses: [500, 502, 503, 504].map((ErrorCode) => ({
          ErrorCode, ErrorCachingMinTTL: 0,
        })),
      }),
    });
    templates.cloudFront.hasResourceProperties("AWS::CloudFront::CachePolicy", {
      CachePolicyConfig: Match.objectLike({ MinTTL: 0, DefaultTTL: 60, MaxTTL: 60 }),
    });
  });

  it("does not provision unused networking, gateways or helper functions", () => {
    for (const template of Object.values(templates)) {
      for (const type of [
        "AWS::EC2::VPC", "AWS::EC2::NatGateway",
        "AWS::Cognito::UserPool", "AWS::ApiGatewayV2::Api",
        "AWS::CDK::Metadata", "Custom::S3AutoDeleteObjects", "Custom::LogRetention",
      ]) {
        template.resourceCountIs(type, 0);
      }
    }
    templates.lambda.hasResourceProperties("AWS::Lambda::Function", {
      Tags: Match.arrayWith([
        { Key: "Environment", Value: "dev" },
        { Key: "Owner", Value: "sergioacosta.me" },
        { Key: "Project", Value: "RiffRoute" },
      ]),
    });
  });
});
