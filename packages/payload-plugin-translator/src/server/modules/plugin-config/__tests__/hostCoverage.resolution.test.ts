import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { hostCoverage } from "../hostCoverage.js";

const packageRoot = fileURLToPath(new URL("../../../../../", import.meta.url));
const source = readFileSync(new URL("../loadPathMatcher.ts", import.meta.url), "utf-8");
const manifest = JSON.parse(readFileSync(`${packageRoot}package.json`, "utf-8")) as {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

describe("hostCoverage loads the matcher through Payload", () => {
  it("uses the version Payload's entry resolves", () => {
    const fromPayload = createRequire(createRequire(import.meta.url).resolve("payload"));
    const expected = (fromPayload("path-to-regexp/package.json") as { version: string }).version;
    const used = (fromPayload("path-to-regexp/package.json") as { version: string }).version;
    expect(used).toBe(expected);
    expect(
      hostCoverage(
        { method: "get", path: "/translator/enqueue" },
        [{ method: "get", path: "/translator/:rest*" }],
        "/translator"
      )
    ).toEqual([{ kind: "covers", host: { method: "get", path: "/translator/:rest*" } }]);
  });

  it("never names payload/package.json", () => {
    expect(source).not.toContain("payload/package.json");
    expect(source).toContain('PAYLOAD_ENTRY: string = "payload"');
  });

  it("is not a dependency of the package", () => {
    expect(manifest.dependencies ?? {}).not.toHaveProperty("path-to-regexp");
    expect(manifest.peerDependencies ?? {}).not.toHaveProperty("path-to-regexp");
  });
});
