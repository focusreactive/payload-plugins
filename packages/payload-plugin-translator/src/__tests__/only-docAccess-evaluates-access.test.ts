import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Which evaluator is asked decides which rule a user is held to, and a collection `header` and a
 * global `header` share a slug but not a rule — so the choice is made in `docAccess.ts` alone.
 */
const SRC = dirname(dirname(fileURLToPath(import.meta.url)));
const THE_ONE_FILE = join("server", "shared", "access", "docAccess.ts");
const EVALUATOR = /\bdocAccessOperation(?:Global)?\b/u;

const isShipped = (relativePath: string) =>
  relativePath.endsWith(".ts") && !relativePath.split(sep).includes("__tests__");

const shippedFiles = (): string[] =>
  readdirSync(SRC, { recursive: true, encoding: "utf-8" }).filter(isShipped);

type Sources = ReadonlyArray<{ file: string; text: string }>;

const namingTheEvaluators = (sources: Sources): string[] =>
  sources
    .filter(({ file, text }) => file !== THE_ONE_FILE && EVALUATOR.test(text))
    .map(({ file }) => file);

describe("only docAccess.ts asks Payload's access evaluators", () => {
  it("reports a file that names the collection evaluator", () => {
    const fixture: Sources = [
      {
        file: join("server", "features", "x.ts"),
        text: 'import { docAccessOperation } from "payload";',
      },
    ];

    expect(namingTheEvaluators(fixture)).toStrictEqual([join("server", "features", "x.ts")]);
  });

  it("reports a file that names the global evaluator", () => {
    const fixture: Sources = [
      { file: join("server", "modules", "y.ts"), text: "docAccessOperationGlobal({})" },
    ];

    expect(namingTheEvaluators(fixture)).toStrictEqual([join("server", "modules", "y.ts")]);
  });

  it("does not report docAccess.ts itself", () => {
    expect(namingTheEvaluators([{ file: THE_ONE_FILE, text: "docAccessOperation" }])).toStrictEqual(
      []
    );
  });

  it("holds over the shipped source", () => {
    const sources = shippedFiles().map((file) => ({
      file,
      text: readFileSync(join(SRC, file), "utf-8"),
    }));

    expect(sources.some(({ file }) => file === THE_ONE_FILE)).toBe(true);
    expect(namingTheEvaluators(sources)).toStrictEqual([]);
  });
});
