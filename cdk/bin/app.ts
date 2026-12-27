import { resolve } from "node:path";
import { App } from "aws-cdk-lib";
import { configuration, parseDeploymentEnvironment } from "../config/index.ts";
import { createStacks } from "../lib/index.ts";
import { LAMBDA_DIRECTORY, WEB_DIRECTORY } from "../../shared/constants.ts";

const app = new App();

createStacks(
  app,
  configuration,
  parseDeploymentEnvironment(process.env),
  resolve(import.meta.dirname, "../..", WEB_DIRECTORY, LAMBDA_DIRECTORY),
);
