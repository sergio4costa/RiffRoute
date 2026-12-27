import { CfnOutput, RemovalPolicy, Stack } from "aws-cdk-lib";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import type { Construct } from "constructs";
import type { HostingStackProps } from "../types/index.d.ts";
import { SESSION_SECRET_LENGTH, SHARED_PASSWORD_LENGTH } from "../../config/index.ts";

export class AuthStack extends Stack {
  readonly password: Secret;
  readonly sessionKey: Secret;

  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, props);
    this.password = new Secret(this, "SharedPassword", {
      generateSecretString: { passwordLength: SHARED_PASSWORD_LENGTH, excludePunctuation: true },
      removalPolicy: RemovalPolicy.RETAIN,
    });
    this.sessionKey = new Secret(this, "SessionKey", {
      generateSecretString: { passwordLength: SESSION_SECRET_LENGTH, excludePunctuation: true },
      removalPolicy: RemovalPolicy.RETAIN,
    });
    new CfnOutput(this, "SharedPasswordSecretArn", { value: this.password.secretArn });
  }
}
