import { CfnOutput, CfnParameter, Duration, Stack } from "aws-cdk-lib";
import { Certificate } from "aws-cdk-lib/aws-certificatemanager";
import {
  AllowedMethods, CachePolicy, CfnOriginAccessControl, Distribution, HttpVersion,
  OriginRequestPolicy, PriceClass, ResponseHeadersPolicy, SecurityPolicyProtocol, ViewerProtocolPolicy,
} from "aws-cdk-lib/aws-cloudfront";
import { FunctionUrlOrigin, S3BucketOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import { AnyPrincipal, Effect, PolicyDocument, PolicyStatement, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import type { IFunctionUrl } from "aws-cdk-lib/aws-lambda";
import { CfnBucketPolicy, type IBucket } from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import {
  CATALOG_OBJECT_PATTERN, CATALOG_ROUTE_PATTERN, CERTIFICATE_ARN_OUTPUT, CERTIFICATE_ARN_PATTERN,
  CLOUDFRONT_SERVICE_PRINCIPAL, ORIGIN_ERROR_STATUSES, STATIC_ASSETS_OBJECT_PATTERN,
  STATIC_ASSETS_ROUTE_PATTERN, WEB_ACL_ARN_PATTERN,
} from "../../config/index.ts";

interface CloudFrontStackProps extends HostingStackProps {
  readonly functionUrl: IFunctionUrl;
  readonly assetsBucket: IBucket;
  readonly accessLogsBucket: IBucket;
}

export class CloudFrontStack extends Stack {
  constructor(scope: Construct, id: string, props: CloudFrontStackProps) {
    super(scope, id, props);
    const webAclArn = new CfnParameter(this, "WebAclArn", {
      type: "String",
      allowedPattern: WEB_ACL_ARN_PATTERN,
    });
    const certificateArn = new CfnParameter(this, CERTIFICATE_ARN_OUTPUT, {
      type: "String",
      allowedPattern: CERTIFICATE_ARN_PATTERN,
    });
    const origin = FunctionUrlOrigin.withOriginAccessControl(props.functionUrl, {
      connectionAttempts: props.configuration.hosting.originConnectionAttempts,
      readTimeout: Duration.seconds(props.configuration.lambda.timeout),
    });
    const assetsAccess = new CfnOriginAccessControl(this, "StaticAssetsAccess", {
      originAccessControlConfig: {
        name: `${props.configuration.functionName}-assets`,
        originAccessControlOriginType: "s3",
        signingBehavior: "always",
        signingProtocol: "sigv4",
      },
    });
    const assetsOrigin = S3BucketOrigin.withBucketDefaults(props.assetsBucket, {
      originAccessControlId: assetsAccess.attrId,
    });
    const catalogCache = new CachePolicy(this, "CatalogCache", {
      minTtl: Duration.seconds(0),
      defaultTtl: Duration.seconds(props.configuration.hosting.catalogCacheMaxAgeSeconds),
      maxTtl: Duration.seconds(props.configuration.hosting.catalogCacheMaxAgeSeconds),
      enableAcceptEncodingGzip: true,
      enableAcceptEncodingBrotli: true,
    });
    const distribution = new Distribution(this, "Web", {
      webAclId: webAclArn.valueAsString,
      domainNames: [props.configuration.hosting.domainName],
      certificate: Certificate.fromCertificateArn(this, "Certificate", certificateArn.valueAsString),
      minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2025,
      comment: `${props.configuration.project} prototype`,
      defaultBehavior: {
        origin,
        allowedMethods: AllowedMethods.ALLOW_ALL,
        cachePolicy: CachePolicy.CACHING_DISABLED,
        originRequestPolicy: OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
        compress: true,
      },
      additionalBehaviors: {
        [STATIC_ASSETS_ROUTE_PATTERN]: {
          origin: assetsOrigin,
          cachePolicy: CachePolicy.CACHING_OPTIMIZED,
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
          compress: true,
        },
        [CATALOG_ROUTE_PATTERN]: {
          origin: assetsOrigin,
          cachePolicy: catalogCache,
          viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          responseHeadersPolicy: ResponseHeadersPolicy.SECURITY_HEADERS,
          compress: true,
        },
      },
      errorResponses: ORIGIN_ERROR_STATUSES.map((httpStatus) => ({
        httpStatus, ttl: Duration.seconds(props.configuration.hosting.errorCacheTtlSeconds),
      })),
      httpVersion: HttpVersion.HTTP2,
      priceClass: PriceClass[props.configuration.priceClass],
      enableLogging: true,
      logBucket: props.accessLogsBucket,
      logFilePrefix: props.configuration.hosting.accessLogPrefix,
      logIncludesCookies: false,
    });
    // Keep distribution-scoped permissions here to avoid a reverse stack dependency.
    const policyDocument: unknown = new PolicyDocument({
      statements: [
        new PolicyStatement({
          actions: ["s3:GetObject"],
          resources: [STATIC_ASSETS_OBJECT_PATTERN, CATALOG_OBJECT_PATTERN].map((pattern) => props.assetsBucket.arnForObjects(pattern)),
          principals: [new ServicePrincipal(CLOUDFRONT_SERVICE_PRINCIPAL)],
          conditions: { StringEquals: {
            "AWS:SourceArn": distribution.distributionArn, "AWS:SourceAccount": this.account,
          } },
        }),
        new PolicyStatement({
          effect: Effect.DENY,
          actions: ["s3:*"],
          resources: [props.assetsBucket.bucketArn, props.assetsBucket.arnForObjects("*")],
          principals: [new AnyPrincipal()],
          conditions: { Bool: { "aws:SecureTransport": "false" } },
        }),
      ],
    }).toJSON();
    new CfnBucketPolicy(this, "StaticAssetsPolicy", {
      bucket: props.assetsBucket.bucketName,
      policyDocument,
    });
    new CfnOutput(this, "WebsiteUrl", {
      value: `https://${distribution.distributionDomainName}`,
    });
  }
}
