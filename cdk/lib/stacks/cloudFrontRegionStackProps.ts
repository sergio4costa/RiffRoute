import { BootstraplessSynthesizer } from "aws-cdk-lib";
import { CLOUDFRONT_REGION } from "../../config/index.ts";
import type { HostingStackProps } from "../types/index.d.ts";

export const cloudFrontRegionStackProps = (props: HostingStackProps): HostingStackProps => {
  const bootstrapRolePrefix = `arn:\${AWS::Partition}:iam::\${AWS::AccountId}:role/cdk-${props.configuration.bootstrapQualifier}`;
  const bootstrapRoleSuffix = `-\${AWS::AccountId}-${props.configuration.region}`;
  return {
    ...props,
    env: { account: props.env?.account, region: CLOUDFRONT_REGION },
    synthesizer: new BootstraplessSynthesizer({
      deployRoleArn: `${bootstrapRolePrefix}-deploy-role${bootstrapRoleSuffix}`,
      cloudFormationExecutionRoleArn: `${bootstrapRolePrefix}-cfn-exec-role${bootstrapRoleSuffix}`,
    }),
  };
};
