import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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

  it("catches payload.db, also destructured or by bracket, but not another object's db", () => {
    expect(summary("payload-db", "db.ts")).toEqual([
      "caught",
      "caughtDestructured",
      "caughtBracket",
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
      });
      expect(found).toMatchObject([
        { line: 5, allow: { reason: "renders escaped text only", accepted: true } },
      ]);
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });

  describe("a file that only tests import", () => {
    const SINK =
      "export const show = (el: Element, html: string) => {\n  el.innerHTML = html;\n};\n";

    const filesReported = (files: Record<string, string>) => {
      const workspace = mkdtempSync(join(tmpdir(), "security-check-"));
      try {
        copyFileSync(join(dir, "tsconfig.json"), join(workspace, "tsconfig.json"));
        for (const [file, text] of Object.entries(files)) {
          mkdirSync(dirname(join(workspace, file)), { recursive: true });
          writeFileSync(join(workspace, file), text);
        }
        return createScanner()({
          key: "published",
          dir: workspace,
          scope: { localApi: true, rawEndpoint: true },
        }).map(({ file }) => file);
      } finally {
        rmSync(workspace, { recursive: true, force: true });
      }
    };
    const plugin = {
      "src/index.ts": 'export * from "./show";\n',
      "src/show.ts": SINK,
      "src/helper.ts": SINK,
      "tests/show.test.ts": 'import "../src/index";\nimport "../src/helper";\n',
    };

    it("is reported with all it imports when the package publishes it", () => {
      const exports = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } };
      expect(filesReported({ ...plugin, "package.json": JSON.stringify({ exports }) })).toEqual([
        "src/show.ts",
      ]);
    });

    it("is reported when a bundled entry has another folder in dist than in src", () => {
      const exports = { "./show": "./dist/admin/show.js" };
      expect(filesReported({ ...plugin, "package.json": JSON.stringify({ exports }) })).toEqual([
        "src/show.ts",
      ]);
    });

    it("is reported when Payload or Next loads it", () => {
      expect(
        filesReported({
          "src/payload.config.ts": 'export * from "./show";\n',
          "src/show.ts": SINK,
          "tests/show.test.ts": 'import "../src/payload.config";\n',
        })
      ).toEqual(["src/show.ts"]);
    });

    it("fails for a published file without a source, instead of passing over it", () => {
      const exports = { "./gone": "./dist/gone.js" };
      expect(() =>
        filesReported({ ...plugin, "package.json": JSON.stringify({ exports }) })
      ).toThrow("dist/gone");
    });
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

  it("catches Local API methods that are destructured, aliased, bound or reached by bracket", () => {
    expect(summary("local-api", "localApiAliases.ts")).toEqual([
      "destructured",
      "destructuredRenamed",
      "destructuredParameter",
      "destructuredAssignment",
      "aliased",
      "bound",
      "bracket",
      "optionalCall",
      "dynamicKey",
    ]);
  });

  it("judges an untyped receiver in JavaScript by the name payload", () => {
    expect(summary("local-api", "localApiUntyped.js")).toEqual([
      "caught",
      "caughtThroughRequest",
      "caughtDestructured",
    ]);
  });

  it("scans .jsx and .mjs files", () => {
    expect(summary("raw-html", "htmlSinks.jsx")).toEqual(["caught"]);
    expect(summary("raw-html", "rawHtmlBracket.mjs")).toEqual(["caughtBracket", "caughtInsert"]);
  });

  it("catches HTTP clients and aliased fetch with a computed URL, not a fixed origin", () => {
    expect(summary("server-fetch", "httpClients.ts")).toEqual([
      "axiosCaught",
      "axiosCreateCaught",
      "gotCaught",
      "httpsCaught",
      "namespaceCaught",
      "requireCaught",
      "dynamicImportCaught",
      "xhrCaught",
      "socketCaught",
      "fetchAliasCaught",
      "fetchBracketCaught",
      "fetchHostFromInput",
      "fetchProtocolRelative",
      "axiosAllowed accepted",
    ]);
  });

  it("exempts client code only while no server code imports it", () => {
    expect(summary("server-fetch", "clientImportedByServer.ts")).toEqual(["load"]);
    expect(summary("server-fetch", "clientViaHook.ts")).toEqual([]);
    expect(summary("server-fetch", "clientHook.ts")).toEqual([]);
    expect(summary("server-fetch", "clientBehindBarrel.ts")).toEqual([]);
  });

  it("leaves test support files and operator scripts alone", () => {
    expect(occurrences.some(({ file }) => file.includes("supportOnly"))).toBe(false);
    expect(occurrences.some(({ file }) => file.startsWith("scripts/"))).toBe(false);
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
