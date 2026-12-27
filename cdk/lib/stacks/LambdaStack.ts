import { ArnFormat, Duration, RemovalPolicy, Size, Stack } from "aws-cdk-lib";
import { PolicyStatement, Role, ServicePrincipal } from "aws-cdk-lib/aws-iam";
import type { ITable } from "aws-cdk-lib/aws-dynamodb";
import {
  Alias, Architecture, Code, Function, type FunctionUrl, FunctionUrlAuthType,
  InvokeMode, LayerVersion, Runtime, RuntimeFamily, Tracing,
} from "aws-cdk-lib/aws-lambda";
import type { ILogGroup } from "aws-cdk-lib/aws-logs";
import type { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import {
  LAMBDA_ADAPTER_LAYER_NAME, LAMBDA_HANDLER, LAMBDA_SERVICE_PRINCIPAL, LOCATION_PLACE_ACTION, LOCATION_PLACE_SERVICE,
  LOCATION_PROVIDER_NAME, LOCATION_ROUTE_ACTION, LOCATION_ROUTE_SERVICE, TOURS_DATABASE_ACTIONS,
} from "../../config/index.ts";

interface LambdaStackProps extends HostingStackProps {
  readonly logGroup: ILogGroup;
  readonly codePath: string;
  readonly toursTable: ITable;
  readonly password: ISecret;
  readonly sessionKey: ISecret;
}

export class LambdaStack extends Stack {
  readonly functionUrl: FunctionUrl;

  constructor(scope: Construct, id: string, props: LambdaStackProps) {
    super(scope, id, props);
    const config = props.configuration;
    const settings = config.lambda;
    const role = new Role(this, "WebExecutionRole", {
      assumedBy: new ServicePrincipal(LAMBDA_SERVICE_PRINCIPAL),
    });
    props.logGroup.grantWrite(role);
    props.password.grantRead(role);
    props.sessionKey.grantRead(role);
    role.addToPolicy(new PolicyStatement({
      actions: TOURS_DATABASE_ACTIONS,
      resources: [props.toursTable.tableArn],
    }));
    for (const [service, action] of [[LOCATION_ROUTE_SERVICE, LOCATION_ROUTE_ACTION], [LOCATION_PLACE_SERVICE, LOCATION_PLACE_ACTION]]) {
      role.addToPolicy(new PolicyStatement({
        actions: [action],
        resources: [this.formatArn({
          service, region: config.region, account: "", resource: "provider",
          resourceName: LOCATION_PROVIDER_NAME, arnFormat: ArnFormat.SLASH_RESOURCE_NAME,
        })],
      }));
    }
    const adapter = LayerVersion.fromLayerVersionArn(this, "WebAdapter", this.formatArn({
      service: "lambda",
      account: settings.adapterLayerAccount,
      resource: "layer",
      resourceName: `${LAMBDA_ADAPTER_LAYER_NAME}:${settings.adapterLayerVersion}`,
      arnFormat: ArnFormat.COLON_RESOURCE_NAME,
    }));
    const webFunction = new Function(this, "Web", {
      functionName: config.functionName,
      runtime: new Runtime(settings.runtime, RuntimeFamily.NODEJS),
      architecture: Architecture.custom(settings.architecture),
      handler: LAMBDA_HANDLER,
      code: Code.fromAsset(props.codePath),
      role,
      layers: [adapter],
      memorySize: settings.memorySize,
      timeout: Duration.seconds(settings.timeout),
      ephemeralStorageSize: Size.mebibytes(settings.ephemeralStorageSize),
      environment: {
        ...settings.environment,
        TOURS_TABLE_NAME: props.toursTable.tableName,
        AUTH_PASSWORD_SECRET_ARN: props.password.secretArn,
        AUTH_SESSION_SECRET_ARN: props.sessionKey.secretArn,
      },
      logGroup: props.logGroup,
      tracing: Tracing.DISABLED,
      currentVersionOptions: { removalPolicy: RemovalPolicy.DESTROY },
    });
    const live = new Alias(this, "Live", {
      aliasName: settings.aliasName,
      version: webFunction.currentVersion,
      provisionedConcurrentExecutions: settings.provisionedConcurrentExecutions,
    });
    this.functionUrl = live.addFunctionUrl({
      authType: FunctionUrlAuthType.AWS_IAM,
      invokeMode: InvokeMode.RESPONSE_STREAM,
    });
  }
}
