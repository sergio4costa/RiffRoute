import { CfnOutput, Stack } from "aws-cdk-lib";
import { Certificate, CertificateValidation } from "aws-cdk-lib/aws-certificatemanager";
import type { Construct } from "constructs";
import { CERTIFICATE_ARN_OUTPUT } from "../../config/index.ts";
import type { HostingStackProps } from "../types/index.d.ts";
import { cloudFrontRegionStackProps } from "./cloudFrontRegionStackProps.ts";

export class CertificateStack extends Stack {
  constructor(scope: Construct, id: string, props: HostingStackProps) {
    super(scope, id, cloudFrontRegionStackProps(props));
    const certificate = new Certificate(this, "Certificate", {
      domainName: props.configuration.hosting.domainName,
      validation: CertificateValidation.fromDns(),
    });
    new CfnOutput(this, CERTIFICATE_ARN_OUTPUT, { value: certificate.certificateArn });
  }
}
