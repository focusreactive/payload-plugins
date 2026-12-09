import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { ENTRY_POINTS, SRC } from "./entry-points.js";

const PACKAGE = path.join(SRC, "..");

type Entry = (typeof ENTRY_POINTS)[number];

type ExportTarget = { import: string; types: string };

const manifest = JSON.parse(readFileSync(path.join(PACKAGE, "package.json"), "utf-8")) as {
  name: string;
  exports: Record<string, ExportTarget>;
};

const subpathOf = (entry: Entry): string => {
  const directory = path.dirname(entry);
  return directory === "." ? "." : `./${directory}`;
};

const published = Object.keys(manifest.exports)
  .filter((key) => !key.startsWith("./client/"))
  .sort();

const aliased = ts.readConfigFile(path.join(PACKAGE, "tsconfig.check.json"), ts.sys.readFile).config
  .compilerOptions.paths as Record<string, string[]>;

const aliasOf = (entry: Entry): string => {
  return manifest.name + subpathOf(entry).replace(/^\./u, "");
};

const wanted = ENTRY_POINTS.map(subpathOf).sort();

describe("the exports map matches the entry points", () => {
  it.each(ENTRY_POINTS)("%s is exported and built to its own dist files", (entry) => {
    const dist = subpathOf(entry).replace(/^\./u, "./dist");
    expect(manifest.exports[subpathOf(entry)]).toEqual({
      import: `${dist}/index.js`,
      types: `${dist}/index.d.ts`,
    });
  });

  it("carries no subpath that is not an entry point", () => {
    expect(published).toEqual(wanted);
  });

  it.each(ENTRY_POINTS)("%s is resolved to its own source file in tsconfig.check.json", (entry) => {
    expect(aliased[aliasOf(entry)]).toEqual([`./src/${entry}`]);
  });

  it("aliases no subpath that is not an entry point", () => {
    expect(Object.keys(aliased).sort()).toEqual(ENTRY_POINTS.map(aliasOf).sort());
  });
});
