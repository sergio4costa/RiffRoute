import type { StackProps } from "aws-cdk-lib";
import type { Configuration } from "../../config/index.ts";

export interface HostingStackProps extends StackProps {
  readonly configuration: Configuration;
}
