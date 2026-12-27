import BaseEnvironment from "@jest/environment-jsdom-abstract";
import type { EnvironmentContext, JestEnvironmentConfig } from "@jest/environment";
import * as jsdom from "jsdom";

export default class JsdomEnvironment extends BaseEnvironment {
  constructor(config: JestEnvironmentConfig, context: EnvironmentContext) {
    super(config, context, jsdom);
    this.global.Response = globalThis.Response;
  }
}
