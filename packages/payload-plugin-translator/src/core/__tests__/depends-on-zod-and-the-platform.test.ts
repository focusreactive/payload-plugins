import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * What the host-neutral core is allowed to reach, now that it reaches for something.
 *
 * The core carried a dependency-free rule, and that rule was relaxed on purpose: two guards parse
 * foreign data — a stored fingerprint column and the host's `custom` bag — and hand-rolled type
 * guards for those read worse than a schema. Zod went in, and the rule became a list of one that
 * nothing wrote down and nothing checked. A list of one that nothing checks is how a second entry
 * arrives without a decision.
 *
 * So the list lives here, and it covers relative paths as well as packages, because a core that
 * may not import `payload` but may import `../../server` is not host-neutral either:
 *
 * - zod, because that is what was decided;
 * - the Node standard library, which is the platform rather than a dependency and travels
 *   anywhere the core could be lifted to;
 * - its own files, and the traversal engine's barrel — the one thing outside itself the core
 *   reaches, through the barrel the engine rule already requires.
 *
 * Specifiers are read from the parsed file rather than matched in its text, because prose
 * containing the word `from` followed by a quoted phrase is indistinguishable from an import to a
 * regular expression — a comment in `walkFields.ts` is exactly that, and it failed the first
 * version of this scan.
 *
 * Adding to the list is a design decision about portability and weight. Failing this scan is where
 * that decision gets made rather than noticed later.
 */
const CORE = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENGINE_BARREL = join(CORE, "..", "traversal", "index");

/** Zod is the decided exception; `node:` is the platform the core already assumes. */
const allowedPackage = (specifier: string): boolean =>
  specifier === "zod" || specifier.startsWith("zod/") || specifier.startsWith("node:");

/** A relative path may stay inside the core, or reach the engine through its barrel. */
const allowedPath = (from: string, specifier: string): boolean => {
  const target = resolve(dirname(from), specifier).replace(/\.(?:js|ts|tsx|mjs|mts)$/u, "");
  return target === ENGINE_BARREL || target.startsWith(CORE + sep);
};

/** A test does not ship, wherever it sits — and one in this tree sits outside `__tests__`. */
const SHIPPED = /\.[cm]?tsx?$/u;
const A_TEST = /\.(?:test|spec)\.[cm]?tsx?$/u;

const shippedFilesIn = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...shippedFilesIn(full));
    else if (SHIPPED.test(entry.name) && !A_TEST.test(entry.name)) out.push(full);
  }
  return out;
};

/**
 * Every form that names a module: the declarations, `import x = require(...)`, the inline
 * `import("…").T` type, and a dynamic import written with either quoting.
 */
const specifiersIn = (file: string): string[] => {
  const parsed = ts.createSourceFile(
    file,
    readFileSync(file, "utf-8"),
    ts.ScriptTarget.Latest,
    true
  );
  const found: string[] = [];
  const take = (node: ts.Node | undefined): void => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      found.push(node.text);
    }
  };

  const walk = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      take(node.moduleSpecifier);
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      take(node.moduleReference.expression);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      take(node.argument.literal);
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
      node.arguments.length > 0
    ) {
      take(node.arguments[0]);
    }
    ts.forEachChild(node, walk);
  };
  walk(parsed);

  for (const reference of parsed.typeReferenceDirectives) found.push(reference.fileName);
  return found;
};

const reachesOutsideIn = (file: string): string[] =>
  specifiersIn(file).filter((specifier) =>
    specifier.startsWith(".") ? !allowedPath(file, specifier) : !allowedPackage(specifier)
  );

describe("the host-neutral core reaches zod, the platform, itself and the engine, and nothing else", () => {
  const files = shippedFilesIn(CORE);

  it("has source files to scan", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("still reaches for zod, so the package arm is proving something", () => {
    expect(files.some((file) => specifiersIn(file).includes("zod"))).toBe(true);
  });

  it("still reaches the engine barrel, so the path arm is proving something", () => {
    expect(
      files.some((file) =>
        specifiersIn(file).some(
          (specifier) => specifier.startsWith(".") && specifier.endsWith("traversal/index.js")
        )
      )
    ).toBe(true);
  });

  it.each(files.map((file) => [relative(CORE, file), file]))(
    "%s reaches nothing else",
    (_label, file) => {
      expect(reachesOutsideIn(file)).toEqual([]);
    }
  );
});
