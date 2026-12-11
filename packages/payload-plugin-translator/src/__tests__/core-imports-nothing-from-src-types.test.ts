import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Core is the bottom layer: `src/types` already imports it, so an import the other way closes a
 * cycle. Tests are outside the import zones, so only the files core ships are scanned.
 */
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CORE = path.join(SRC, "core");
const TYPES = path.join(SRC, "types");

const specifiersIn = (text: string): string[] => {
  const source = ts.createSourceFile("file.ts", text, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      found.push(node.moduleSpecifier.text);
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] !== undefined &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      found.push(node.arguments[0].text);
    }
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      if (ts.isStringLiteral(node.argument.literal)) found.push(node.argument.literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

const reachesIntoTypes = (file: string, text: string): string[] => {
  return specifiersIn(text).filter((specifier) => {
    if (!specifier.startsWith(".")) return false;
    const resolved = path.resolve(path.dirname(file), specifier);
    return resolved === TYPES || resolved.startsWith(`${TYPES}${path.sep}`);
  });
};

const filesIn = (dir: string): string[] => {
  return readdirSync(dir, { recursive: true, encoding: "utf-8" })
    .filter((file) => file.endsWith(".ts") || file.endsWith(".tsx"))
    .filter((file) => !file.split(path.sep).includes("__tests__"))
    .map((file) => path.join(dir, file));
};

describe("core imports nothing from src/types", () => {
  it("finds the files", () => {
    expect(filesIn(CORE).length).toBeGreaterThan(0);
  });

  it("holds across src/core", () => {
    const offenders = filesIn(CORE).filter(
      (file) => reachesIntoTypes(file, readFileSync(file, "utf-8")).length > 0
    );
    expect(offenders.map((file) => path.relative(SRC, file))).toEqual([]);
  });

  it.each([
    ['import type { A } from "../../../types/CollectionSchemaMap.js";', "a static import"],
    ['export type { A } from "../../../types/wire/index.js";', "a re-export"],
    ['const a = await import("../../../types/x.js");', "a dynamic import"],
    ['type A = import("../../../types/x.js").A;', "an import type"],
  ])("reports %s (%s)", (text) => {
    const file = path.join(CORE, "domain", "runs", "fixture.ts");
    expect(reachesIntoTypes(file, text)).toHaveLength(1);
  });

  it("lets core import its own siblings", () => {
    const file = path.join(CORE, "domain", "runs", "fixture.ts");
    expect(reachesIntoTypes(file, 'import { a } from "../document-address/index.js";')).toEqual([]);
  });
});
