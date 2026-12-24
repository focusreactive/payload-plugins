import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const typesFiles = (): string[] => {
  return readdirSync(SRC, { recursive: true, encoding: "utf-8" })
    .filter((file) => file.endsWith(".types.ts") && !file.split(path.sep).includes("__tests__"))
    .sort();
};

const isTypeOnly = (statement: ts.Statement): boolean => {
  if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement)) return true;
  if (ts.isImportDeclaration(statement)) return statement.importClause?.isTypeOnly === true;
  if (ts.isExportDeclaration(statement)) return statement.isTypeOnly;
  return false;
};

const valuesIn = (file: string): string[] => {
  const text = readFileSync(path.join(SRC, file), "utf-8");
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  return source.statements
    .filter((statement) => !isTypeOnly(statement))
    .map((statement) => {
      const { line } = source.getLineAndCharacterOfPosition(statement.getStart(source));
      return `${file}:${line + 1}`;
    });
};

describe("a .types.ts file holds only types", () => {
  it("finds the files", () => {
    expect(typesFiles().length).toBeGreaterThan(0);
  });

  it.each(typesFiles())("%s", (file) => {
    expect(valuesIn(file)).toEqual([]);
  });
});
