import { deployHosting } from "../lib/deployment/index.ts";

const STATIC_ASSETS_DIRECTORY = "/build/.next/static";
const CATALOG_DIRECTORY = "/build/public/overture";
const CERTIFICATE_ARN = "arn:aws:acm:us-east-1:123456789012:certificate/12345678-1234-1234-1234-123456789abc";
const readDeploymentOutput = (command: string, args: readonly string[]): string =>
  command === "aws" && args.includes("RiffRouteCertificate-dev") ? `${CERTIFICATE_ARN}\n`
    : command === "aws" && args.includes("RiffRouteSecurity-dev") ? "block\n" : "riffroute-static-assets\n";

describe("Hosting deployment", () => {
  it("uploads immutable assets before deploying the application and CDN", () => {
    const calls: string[] = [];
    const run = jest.fn((command: string, args: readonly string[]) => {
      calls.push([command, ...args].join(" "));
    });
    const read = jest.fn(readDeploymentOutput);

    deployHosting({ run, read, staticAssetsDirectory: STATIC_ASSETS_DIRECTORY, catalogDirectory: CATALOG_DIRECTORY });

    expect(calls[0]).toBe(
      "cdk deploy RiffRouteSecurity-dev --exclusively --require-approval broadening",
    );
    expect(calls[1]).toBe(
      "cdk deploy RiffRouteS3-dev --exclusively --require-approval broadening",
    );
    expect(calls[2]).toContain("s3://riffroute-static-assets/_next/static/");
    expect(run).toHaveBeenNthCalledWith(3, "aws", expect.arrayContaining([
      "sync", STATIC_ASSETS_DIRECTORY, "s3://riffroute-static-assets/_next/static/",
    ]));
    expect(calls[2]).toContain("--profile sergioacosta.me --region us-west-2");
    expect(calls[2]).toContain("--cache-control public,max-age=31536000,immutable");
    expect(calls[2]).not.toContain("--delete");
    expect(calls[3]).toContain("s3://riffroute-static-assets/overture/");
    expect(calls[3]).toContain("--cache-control public,max-age=0,s-maxage=60");
    expect(calls[3]).not.toContain("--delete");
    expect(calls[4]).toBe(
      `cdk deploy --all --require-approval broadening --parameters RiffRouteCloudFront-dev:CertificateArn=${CERTIFICATE_ARN}`,
    );
    expect(read).toHaveBeenCalledWith("aws", expect.arrayContaining([
      "describe-stacks", "--stack-name", "RiffRouteS3-dev",
    ]));
  });

  it("stops before uploading or deploying when the storage output is missing", () => {
    const run = jest.fn();
    expect(() => deployHosting({
      run,
      read: (command, args) =>
        args.includes("RiffRouteS3-dev") ? "None" : readDeploymentOutput(command, args),
      staticAssetsDirectory: STATIC_ASSETS_DIRECTORY,
      catalogDirectory: CATALOG_DIRECTORY,
    })).toThrow();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does not deploy the application when an asset upload fails", () => {
    const run = jest.fn((command: string) => {
      if (command === "aws") {
        throw new Error("Asset upload failed");
      }
    });
    expect(() => deployHosting({
      run, read: readDeploymentOutput, staticAssetsDirectory: STATIC_ASSETS_DIRECTORY, catalogDirectory: CATALOG_DIRECTORY,
    })).toThrow("Asset upload failed");
    expect(run).toHaveBeenCalledTimes(3);
  });

  it("refuses to deploy while the API rate limit is not enforcing", () => {
    const run = jest.fn();
    expect(() => deployHosting({
      run, read: (command, args) => command === "aws" && args.includes("RiffRouteCertificate-dev")
        ? CERTIFICATE_ARN : "count",
      staticAssetsDirectory: STATIC_ASSETS_DIRECTORY, catalogDirectory: CATALOG_DIRECTORY,
    })).toThrow("The public API rate limit must be active before deployment.");
    expect(run).not.toHaveBeenCalled();
  });

  it("stops before deployment when the certificate stack has no issued certificate output", () => {
    const run = jest.fn();
    expect(() => deployHosting({
      run, read: () => "None", staticAssetsDirectory: STATIC_ASSETS_DIRECTORY, catalogDirectory: CATALOG_DIRECTORY,
    })).toThrow();
    expect(run).not.toHaveBeenCalled();
  });
});
