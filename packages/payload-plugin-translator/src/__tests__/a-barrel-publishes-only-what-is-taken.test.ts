import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * A barrel re-exports only what is used outside its own module — the rule in this package's
 * `CLAUDE.md`. It was written down and nothing checked it, and 251 surplus names accumulated
 * underneath it, so the rule now has a scan.
 *
 * The scan reads the module graph through the compiler rather than by matching text, because
 * `export *` publishes names that appear nowhere in the barrel's own source. A regular expression
 * over this package is wrong by 40 names in both directions at once: it misses everything a star
 * republishes, and it calls `askOpenAI` surplus in `translation-providers/openai/index.ts` when
 * that name is public API reached through two stars. Removing what it reports breaks the package.
 *
 * So a name is kept when something outside the barrel's own directory takes it, or when a file
 * re-exports it onward and the name is wanted there in turn. The published entry points are
 * wanted in full: their consumers are outside the package, where no import is visible.
 *
 * The rule allows a name published for a consumer that does not exist yet, when that consumer is a
 * designed, documented next step naming it. There is no allowlist here for that: an exception
 * should cost a conversation, and a list of standing excuses is the state this scan exists to end.
 */
const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGE = path.join(SRC, "..");

const ENTRY_POINTS = [
  path.join(SRC, "index.ts"),
  path.join(SRC, "provider", "index.ts"),
  path.join(SRC, "runner", "index.ts"),
  path.join(SRC, "module", "index.ts"),
  path.join(SRC, "testing", "index.ts"),
];

type EdgeKind = "takes-names" | "takes-everything" | "forwards-names" | "forwards-everything";

type Edge = {
  from: string;
  to: string;
  kind: EdgeKind;
  names: string[];
  /** the name each source name is published under, where a re-export renames it */
  carriedAs: Map<string, string[]>;
  /** for `export * as ns`, the single name the whole module is published under */
  underName: string | null;
};

const blank = (from: string, to: string, kind: EdgeKind): Edge => ({
  from,
  to,
  kind,
  names: [],
  carriedAs: new Map(),
  underName: null,
});

const forwardsNames = (edge: Edge, clause: ts.NamedExports): Edge => {
  for (const element of clause.elements) {
    const source = (element.propertyName ?? element.name).text;
    edge.names.push(source);
    edge.carriedAs.set(source, [...(edge.carriedAs.get(source) ?? []), element.name.text]);
  }
  return edge;
};

const isBarrel = (file: string): boolean => /\/index\.tsx?$/u.test(file);
const label = (file: string): string => path.relative(SRC, file);
const isInside = (importer: string, barrel: string): boolean =>
  importer === barrel || importer.startsWith(path.dirname(barrel) + path.sep);

const readGraph = () => {
  const config = ts.readConfigFile(path.join(PACKAGE, "tsconfig.check.json"), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, PACKAGE);
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const checker = program.getTypeChecker();

  const files = program
    .getSourceFiles()
    .filter((file) => !file.isDeclarationFile && file.fileName.startsWith(SRC + path.sep));

  const published = new Map<string, string[]>();
  for (const file of files) {
    const symbol = checker.getSymbolAtLocation(file);
    published.set(
      file.fileName,
      symbol ? checker.getExportsOfModule(symbol).map((each) => each.getName()) : []
    );
  }

  const fileFor = (specifier: ts.Expression | undefined): string | null => {
    if (!specifier || !ts.isStringLiteral(specifier)) return null;
    const declaration = checker
      .getSymbolAtLocation(specifier)
      ?.declarations?.find((each) => ts.isSourceFile(each));
    const found = declaration ? declaration.fileName : null;
    return found?.startsWith(SRC + path.sep) ? found : null;
  };

  const edges: Edge[] = [];
  for (const file of files) {
    for (const statement of file.statements) {
      if (ts.isImportDeclaration(statement)) {
        const to = fileFor(statement.moduleSpecifier);
        const clause = statement.importClause;
        if (!to || !clause) continue;
        const bound = clause.namedBindings;
        if (bound && ts.isNamespaceImport(bound)) {
          edges.push(blank(file.fileName, to, "takes-everything"));
          continue;
        }
        const edge = blank(file.fileName, to, "takes-names");
        if (clause.name) edge.names.push("default");
        if (bound && ts.isNamedImports(bound)) {
          edge.names.push(
            ...bound.elements.map((element) => (element.propertyName ?? element.name).text)
          );
        }
        edges.push(edge);
      } else if (ts.isExportDeclaration(statement)) {
        const to = fileFor(statement.moduleSpecifier);
        if (!to) continue;
        const clause = statement.exportClause;
        if (clause && ts.isNamedExports(clause)) {
          edges.push(forwardsNames(blank(file.fileName, to, "forwards-names"), clause));
        } else if (clause && ts.isNamespaceExport(clause)) {
          const edge = blank(file.fileName, to, "forwards-everything");
          edge.underName = clause.name.text;
          edges.push(edge);
        } else {
          edges.push(blank(file.fileName, to, "forwards-everything"));
        }
      }
    }

    // `await import("…")` is a real consumer the statement list does not show. Which names it
    // destructures is not followed: counting the whole module keeps the scan from accusing a
    // barrel that is genuinely in use.
    const walk = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length > 0
      ) {
        const to = fileFor(node.arguments[0]);
        if (to) edges.push(blank(file.fileName, to, "takes-everything"));
      }
      ts.forEachChild(node, walk);
    };
    walk(file);
  }

  return { barrels: files.filter((file) => isBarrel(file.fileName)), published, edges };
};

/** `export *` forwards every published name except `default`, which it never carries. */
const forwarded = (names: string[]): string[] => names.filter((name) => name !== "default");

const wantedNames = (published: Map<string, string[]>, edges: Edge[]) => {
  const wanted = new Map<string, Set<string>>();
  const want = (file: string, name: string): boolean => {
    let names = wanted.get(file);
    if (!names) wanted.set(file, (names = new Set()));
    if (names.has(name)) return false;
    names.add(name);
    return true;
  };

  for (const entry of ENTRY_POINTS)
    for (const name of published.get(entry) ?? []) want(entry, name);

  let growing = true;
  const spread = (file: string, names: string[]): void => {
    for (const name of names) if (want(file, name)) growing = true;
  };
  const spreadCarried = (edge: Edge, mine: Set<string> | undefined): void => {
    for (const name of edge.names) {
      const aliases = edge.carriedAs.get(name) ?? [name];
      if (aliases.some((alias) => mine?.has(alias))) spread(edge.to, [name]);
    }
  };

  while (growing) {
    growing = false;

    for (const edge of edges) {
      const theirs = published.get(edge.to) ?? [];
      const mine = wanted.get(edge.from);

      if (edge.kind === "takes-names") {
        if (!isInside(edge.from, edge.to)) spread(edge.to, edge.names);
      } else if (edge.kind === "takes-everything") {
        if (!isInside(edge.from, edge.to)) spread(edge.to, theirs);
      } else if (edge.kind === "forwards-names") {
        spreadCarried(edge, mine);
      } else if (edge.underName !== null) {
        if (mine?.has(edge.underName)) spread(edge.to, theirs);
      } else {
        spread(
          edge.to,
          forwarded(theirs).filter((name) => mine?.has(name))
        );
      }
    }
  }
  return wanted;
};

const { barrels, published, edges } = readGraph();
const wanted = wantedNames(published, edges);

const surveyed = barrels
  .filter((barrel) => !ENTRY_POINTS.includes(barrel.fileName))
  .map((barrel) => {
    const file = barrel.fileName;
    const needs = wanted.get(file) ?? new Set<string>();
    return {
      label: label(file),
      surplus: (published.get(file) ?? []).filter((name) => !needs.has(name)),
      importers: edges.filter((edge) => edge.to === file && !isInside(edge.from, file)).length,
    };
  });

type Barrel = (typeof surveyed)[number];

const publishesOnlyWhatIsTaken = (barrel: Barrel): string | null =>
  barrel.surplus.length === 0
    ? null
    : `${barrel.label} publishes ${barrel.surplus.join(", ")} — nothing outside its own directory takes them. Drop them from the barrel; the code behind them stays where it is.`;

const isReached = (barrel: Barrel): string | null =>
  barrel.importers > 0
    ? null
    : `${barrel.label} is resolved by nothing — delete the file; a barrel nobody imports is a second path to names that already have one.`;

describe("a barrel publishes only what is taken", () => {
  it("has barrels to survey", () => {
    expect(surveyed.length).toBeGreaterThan(0);
  });

  it.each(surveyed.map((each) => [each.label, each] as const))("%s", (_label, barrel) => {
    expect(publishesOnlyWhatIsTaken(barrel)).toBeNull();
  });

  it.each(surveyed.map((each) => [each.label, each] as const))(
    "%s is reached",
    (_label, barrel) => {
      expect(isReached(barrel)).toBeNull();
    }
  );
});
