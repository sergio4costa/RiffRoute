import { configuration, parseConfiguration, parseDeploymentEnvironment } from "../config/index.ts";
import project from "../config/project.json" with { type: "json" };
import defaults from "../config/lambda/defaults.json" with { type: "json" };
import web from "../config/lambda/web.json" with { type: "json" };
import alarms from "../config/alarms/lambda.json" with { type: "json" };

describe("Hosting configuration", () => {
  it("keeps shared environment settings while allowing web-specific overrides", () => {
    const config = parseConfiguration(project, defaults, {
      environment: { NODE_ENV: "test", PORT: "3000" },
    }, alarms);

    expect(config.lambda.environment).toEqual({
      NODE_ENV: "test",
      NEXT_TELEMETRY_DISABLED: "1",
      PORT: "3000",
    });
  });

  it("accepts a function override without replacing the default environment", () => {
    const config = parseConfiguration(project, defaults, { timeout: 15 }, alarms);
    expect(config.lambda.timeout).toBe(15);
    expect(config.lambda.environment).toEqual(defaults.environment);
  });

  it.each([
    { description: "no preinitialized environment", override: { provisionedConcurrentExecutions: 0 } },
    { description: "more than one preinitialized environment", override: { provisionedConcurrentExecutions: 2 } },
    { description: "less than the starting memory budget", override: { memorySize: 128 } },
    { description: "an excessive prototype timeout", override: { timeout: 900 } },
  ])("rejects $description", ({ override }) => {
    expect(() => parseConfiguration(project, defaults, override, alarms)).toThrow();
  });

  it.each([
    { ...project, logRetentionDays: 120 },
    { ...project, accessLogsExpirationDays: 91 },
    { ...project, region: "eu-west-1" },
  ])("rejects retention or region outside the approved configuration", (settings) => {
    expect(() => parseConfiguration(settings, defaults, web, alarms)).toThrow();
  });

  it("requires a real deployment account instead of synthesizing for an unknown account", () => {
    expect(() => parseDeploymentEnvironment({})).toThrow();
    expect(parseDeploymentEnvironment({ CDK_DEFAULT_ACCOUNT: "123456789012" })).toEqual({
      account: "123456789012",
      region: configuration.region,
    });
  });
});
