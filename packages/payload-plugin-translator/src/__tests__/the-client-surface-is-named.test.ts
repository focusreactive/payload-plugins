import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * `clientComponentPath` mints addresses that leave the package: Payload copies each one into the
 * host's generated import map, and Next resolves it there as a bare specifier. So every path it
 * produces has to be a key in `exports`, and `exports` must carry no key it did not produce.
 *
 * Nothing else can hold that. The address is a string literal, so `check-types` sees a `string`;
 * `oxlint` reasons about imports that exist, and the defect here is an export that does not. What
 * is left is this scan — and a host finding out at render time that a component cannot be loaded.
 *
 * Which is why an address assembled from anything but a literal is refused rather than skipped: a
 * scan that silently reads four of five call sites is the failure it was written to prevent.
 */
const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SOURCES = join(PACKAGE, "src");

const MINTED_PATH = /clientComponentPath\(\s*["']([^"']+)["']/gu;
const ANY_CALL = /\bclientComponentPath\(/gu;
const DECLARATION = /\bfunction\s+clientComponentPath\(/gu;

const occurrences = (source: string, pattern: RegExp): number =>
  [...source.matchAll(pattern)].length;

const sourceFilesIn = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFilesIn(full));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
};

type CallSites = { minted: string[]; unreadable: string[] };

const callSites = (): CallSites => {
  const minted = new Set<string>();
  const unreadable: string[] = [];
  for (const file of sourceFilesIn(SOURCES)) {
    const source = readFileSync(file, "utf-8");
    const literals = [...source.matchAll(MINTED_PATH)];
    for (const literal of literals) minted.add(literal[1] as string);
    if (occurrences(source, ANY_CALL) - occurrences(source, DECLARATION) > literals.length) {
      unreadable.push(relative(SOURCES, file));
    }
  }
  return { minted: [...minted].sort(), unreadable: unreadable.sort() };
};

type ExportEntry = { import: string; types: string };

const exportsMap = (): Record<string, ExportEntry> =>
  JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf-8")).exports;

const clientKeys = (): string[] =>
  Object.keys(exportsMap())
    .filter((key) => key.startsWith("./client"))
    .sort();

describe("the client surface is named", () => {
  const { minted, unreadable } = callSites();

  it("finds the addresses the plugin hands to Payload", () => {
    expect(minted.length).toBeGreaterThan(0);
  });

  it("is given every address as a literal it can read", () => {
    expect(unreadable).toEqual([]);
  });

  it("publishes every minted address and nothing else", () => {
    expect(clientKeys()).toEqual(minted.map((path) => `./client/${path}`));
  });

  it.each(minted)("%s resolves to the file that backs it", (path) => {
    expect(exportsMap()[`./client/${path}`]).toEqual({
      import: `./dist/client/${path}.js`,
      types: `./dist/client/${path}.d.ts`,
    });
    expect(
      existsSync(join(SOURCES, "client", `${path}.ts`)) ||
        existsSync(join(SOURCES, "client", `${path}.tsx`))
    ).toBe(true);
  });
});
