import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const ENTRY_POINTS = [
  "index.ts",
  "provider/index.ts",
  "runner/index.ts",
  "module/index.ts",
  "testing/index.ts",
] as const;

type EntryPoint = (typeof ENTRY_POINTS)[number];

export const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const PACKAGE = path.join(SRC, "..");

const config = ts.readConfigFile(path.join(PACKAGE, "tsconfig.check.json"), ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, PACKAGE);

export const program = ts.createProgram(
  ENTRY_POINTS.map((entry) => path.join(SRC, entry)),
  options
);
export const checker = program.getTypeChecker();

export const resolved = (symbol: ts.Symbol): ts.Symbol => {
  return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
};

export const sourceOf = (entry: EntryPoint): ts.SourceFile | undefined => {
  return program.getSourceFile(path.join(SRC, entry));
};

export const exportsOf = (entry: EntryPoint): ts.Symbol[] => {
  const file = sourceOf(entry);
  const entrySymbol = file && checker.getSymbolAtLocation(file);
  return entrySymbol ? checker.getExportsOfModule(entrySymbol) : [];
};
