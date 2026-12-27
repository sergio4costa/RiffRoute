/** @jest-environment node */
import {
  closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync,
  rmSync, statSync, symlinkSync, truncateSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { packageLambda } from "../../scripts/lambda";

describe("Lambda deployment package", () => {
  let directory: string;
  let webDirectory: string;

  const writeFixture = (relativePath: string, content: string): void => {
    const path = join(directory, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "riffroute-package-"));
    webDirectory = join(directory, "web");
    for (const [path, content] of Object.entries({
      "web/.next/standalone/web/package.json": "{}",
      "web/.next/standalone/web/server.js": "// standalone fixture",
      "web/.next/standalone/web/.env": "DO_NOT_DEPLOY=sample",
      "web/.next/standalone/web/coverage/coverage-final.json": "{\"fixture\":true}",
      "web/.next/standalone/web/.next/static/local-start.css": ":root {}",
      "web/.next/static/app.css": ":root {}",
    })) {
      writeFixture(path, content);
    }
  });

  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  it("packages the server without CDN assets, environment files or stale artifacts", () => {
    writeFixture("web/.lambda/stale.txt", "obsolete");
    const output = packageLambda(webDirectory);

    expect(readFileSync(join(output, "web/server.js"), "utf8")).toContain("standalone");
    expect(readFileSync(join(output, "web/package.json"), "utf8")).toBe("{}");
    expect(existsSync(join(output, "package.json"))).toBe(false);
    expect(existsSync(join(output, "web/.next/static/app.css"))).toBe(false);
    expect(existsSync(join(output, "web/.next/static/local-start.css"))).toBe(false);
    expect(readFileSync(join(output, "run.sh"), "utf8"))
      .toBe('#!/bin/sh\nset -eu\ncd "${LAMBDA_TASK_ROOT}"\nexec node web/server.js\n');
    expect(statSync(join(output, "run.sh")).mode & 0o777).toBe(0o755);
    expect(existsSync(join(output, "web/.env"))).toBe(false);
    expect(existsSync(join(output, "web/coverage"))).toBe(false);
    expect(existsSync(join(output, "stale.txt"))).toBe(false);
  });

  it("includes public assets when present and preserves relative runtime symlinks", () => {
    writeFixture("web/public/logo.svg", "<svg />");
    writeFixture("web/public/.env.local", "DO_NOT_DEPLOY=sample");
    symlinkSync("server.js", join(webDirectory, ".next/standalone/web/server-link"));
    const output = packageLambda(webDirectory);

    expect(readFileSync(join(output, "web/public/logo.svg"), "utf8")).toBe("<svg />");
    expect(existsSync(join(output, "web/public/.env.local"))).toBe(false);
    expect(readFileSync(join(output, "web/server-link"), "utf8")).toContain("standalone");
  });

  it("fails before creating a package when a standalone build is missing", () => {
    rmSync(join(webDirectory, ".next/standalone/web/server.js"));
    expect(() => packageLambda(webDirectory)).toThrow();
    expect(existsSync(join(webDirectory, ".lambda"))).toBe(false);
  });

  it("rejects packages too large to safely fit alongside the adapter layer", () => {
    const path = join(webDirectory, ".next/standalone/oversized");
    closeSync(openSync(path, "w"));
    truncateSync(path, 241 * 1024 * 1024);
    expect(() => packageLambda(webDirectory)).toThrow("exceeds 240 MiB");
  });
});
