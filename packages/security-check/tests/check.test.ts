import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { beforeAll, describe, expect, it } from "vitest";

import { baselineOf, compare, fingerprint, pruned } from "../src/baseline";
import type { Occurrence, Rule } from "../src/rules";
import { createScanner } from "../src/workspace";

const dir = fileURLToPath(new URL("fixtures/workspace", import.meta.url));
let occurrences: Occurrence[];

beforeAll(() => {
  occurrences = createScanner()({
    key: "fixtures/workspace",
    dir,
    scope: { localApi: true, rawEndpoint: true },
    skip: undefined,
  });
});

const EXPORT = /export (?:const|async function|function) (\w+)/u;

const exportAround = (file: string, line: number) => {
  const lines = readFileSync(join(dir, file), "utf-8").split("\n").slice(0, line).reverse();
  const match = lines.map((text) => EXPORT.exec(text)).find(Boolean);
  return match?.[1] ?? "file";
};

const summary = (rule: Rule, file: string) =>
  occurrences
    .filter((occurrence) => occurrence.rule === rule && occurrence.file === `src/${file}`)
    .map((occurrence) => {
      const name = exportAround(occurrence.file, occurrence.line);
      return occurrence.allow
        ? `${name} ${occurrence.allow.accepted ? "accepted" : "refused"}`
        : name;
    });

describe("rules", () => {
  it("catches Local API calls on Payload without a literal overrideAccess: false", () => {
    expect(summary("local-api", "localApi.ts")).toEqual([
      "caught",
      "caughtThroughRequest",
      "caughtWhenOverridden",
      "allowed accepted",
      "rejected refused",
    ]);
  });

  it("is not confused by Array.prototype.find or another object's find", () => {
    const codes = occurrences.map((occurrence) => occurrence.code);
    expect(codes.some((code) => code.includes("[1, 2, 3].find"))).toBe(false);
    expect(codes.some((code) => code.includes("notPayload.find"))).toBe(false);
  });

  it("catches payload.db, also destructured, but not another object's db", () => {
    expect(summary("payload-db", "db.ts")).toEqual([
      "caught",
      "caughtDestructured",
      "allowed accepted",
      "rejected refused",
    ]);
  });

  it("catches use server directives in files and functions, not the string", () => {
    expect(summary("use-server", "useServer.ts")).toEqual(["file", "caughtInFunction"]);
    expect(summary("use-server", "allowedUseServer.ts")).toEqual(["file accepted"]);
  });

  it("leaves a use server file alone only when every value it exports is the guard's action()", () => {
    expect(summary("use-server", "guardedUseServer.ts")).toEqual([]);
    expect(summary("use-server", "mixedUseServer.ts")).toEqual(["file"]);
    expect(summary("use-server", "rawExportUseServer.ts")).toEqual(["file"]);
  });

  it("catches raw HTML sinks but not a read of innerHTML", () => {
    expect(summary("raw-html", "html.tsx")).toEqual([
      "caught",
      "caughtAssignment",
      "caughtAssignment",
      "allowed accepted",
      "rejected refused",
    ]);
  });

  it("takes allow comments in JSX only from real comments, on the line an editor shows", () => {
    expect(summary("raw-html", "jsxComments.tsx")).toEqual([
      "allowedInJsxComment accepted",
      "allowedInMultiLineJsxComment accepted",
      "caughtUnderJsxText",
      "allowedAfterLineSeparator accepted",
    ]);
    const lines = readFileSync(join(dir, "src/jsxComments.tsx"), "utf-8").split("\n");
    for (const occurrence of occurrences.filter(({ file }) => file === "src/jsxComments.tsx")) {
      expect(lines[occurrence.line - 1]).toContain("dangerouslySetInnerHTML");
    }
  });

  it("reads the reason without the closing marks of a comment in a file with CRLF line ends", () => {
    const workspace = mkdtempSync(join(tmpdir(), "security-check-"));
    try {
      mkdirSync(join(workspace, "src"));
      copyFileSync(join(dir, "tsconfig.json"), join(workspace, "tsconfig.json"));
      writeFileSync(
        join(workspace, "src/crlf.tsx"),
        [
          "declare const html: string;",
          "export const crlf = () => (",
          "  <section>",
          "    {/* security-allow raw-html: renders escaped text only */}",
          "    <div dangerouslySetInnerHTML={{ __html: html }} />",
          "  </section>",
          ");",
        ].join("\r\n")
      );
      const found = createScanner()({
        key: "crlf",
        dir: workspace,
        scope: { localApi: true, rawEndpoint: true },
        skip: undefined,
      });
      expect(found).toMatchObject([
        { line: 5, allow: { reason: "renders escaped text only", accepted: true } },
      ]);
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });

  it("catches server fetch with a computed URL, not with a constant one or in client code", () => {
    expect(summary("server-fetch", "fetch.ts")).toEqual([
      "caught",
      "caughtOnGlobal",
      "allowed accepted",
      "rejected refused",
    ]);
    expect(summary("server-fetch", "clientFetch.ts")).toEqual([]);
  });

  it("catches endpoint object literals but not an endpoint passed in", () => {
    expect(summary("raw-endpoint", "endpoints.ts")).toEqual([
      "collection",
      "typed",
      "pushed",
      "allowed accepted",
      "rejected refused",
    ]);
  });
});

const violation = (rule: Rule, code: string): Occurrence => ({
  rule,
  file: "src/a.ts",
  line: 1,
  code,
});

describe("baseline", () => {
  it("fails only on violations beyond the baseline and reports entries that are gone", () => {
    const baseline = baselineOf([
      violation("local-api", "payload.find()"),
      violation("raw-html", "x"),
    ]);
    const result = compare(
      [violation("local-api", "payload.find()"), violation("local-api", "payload.find()")],
      baseline
    );
    expect(result.fresh.map(fingerprint)).toEqual(["src/a.ts: payload.find()"]);
    expect(result.stale).toEqual([{ rule: "raw-html", entry: "src/a.ts: x" }]);
    expect(result.remaining).toEqual({ "local-api": 1 });
    expect(pruned(baseline, result.stale)).toEqual({ "local-api": ["src/a.ts: payload.find()"] });
  });
});
