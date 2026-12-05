import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

const MAX_STATEMENTS = 80;
const MAX_FUNCTIONS = 8;

const FROZEN: Readonly<Record<string, { statements: number; functions: number }>> = {
  "testing/TaskRunner.invariants.ts": { statements: 226, functions: 11 },
  "server/modules/plugin-config/PluginConfigBuilder.ts": { statements: 116, functions: 4 },
  "core/kernel/lexical/collectInlineFragments.ts": { statements: 98, functions: 9 },
  "server/modules/task-runner/payload-jobs-runner/PayloadJobsRunnerProvider.ts": {
    statements: 97,
    functions: 2,
  },
  "server/modules/auto-translate/AutoTranslate.wiring.ts": { statements: 94, functions: 12 },
  "server/modules/task-runner/payload-jobs-runner/PayloadJobsTaskRunner.ts": {
    statements: 88,
    functions: 2,
  },
  "languages/payload-lexical/PayloadLexical.language.ts": { statements: 86, functions: 11 },
  "languages/payload-fields/PayloadFields.language.ts": { statements: 84, functions: 7 },
  "client/entities/translation/model/fieldSelection.ts": { statements: 49, functions: 10 },
};

type Measured = { file: string; statements: number; functions: number };

const sourceFilesIn = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") out.push(...sourceFilesIn(full));
      continue;
    }
    if (/\.tsx?$/u.test(entry.name) && !/\.test\.tsx?$/u.test(entry.name)) out.push(full);
  }
  return out;
};

const statementsIn = (source: ts.SourceFile): number => {
  let found = 0;
  const visit = (node: ts.Node): void => {
    if (ts.isStatement(node) && !ts.isBlock(node)) found += 1;
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(source, visit);
  return found;
};

const holdsAFunction = (declaration: ts.VariableDeclaration): boolean => {
  const value = declaration.initializer;
  return value !== undefined && (ts.isArrowFunction(value) || ts.isFunctionExpression(value));
};

const functionsIn = (source: ts.SourceFile): number => {
  let found = 0;
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement)) {
      found += 1;
    } else if (ts.isVariableStatement(statement)) {
      found += statement.declarationList.declarations.filter(holdsAFunction).length;
    }
  }
  return found;
};

const measure = (full: string): Measured => {
  const source = ts.createSourceFile(
    full,
    readFileSync(full, "utf-8"),
    ts.ScriptTarget.Latest,
    true
  );
  return {
    file: relative(SRC, full),
    statements: statementsIn(source),
    functions: functionsIn(source),
  };
};

const tooBig = (m: Measured): boolean => {
  return m.statements > MAX_STATEMENTS || m.functions > MAX_FUNCTIONS;
};

describe("a source file stays small enough to read in one sitting", () => {
  const measured = sourceFilesIn(SRC).map(measure);

  it(`holds at most ${MAX_STATEMENTS} statements and ${MAX_FUNCTIONS} functions`, () => {
    const offenders = measured.filter((m) => tooBig(m) && !(m.file in FROZEN));

    expect(offenders).toEqual([]);
  });

  it("never lets a file that was already too big grow further", () => {
    const grown = measured
      .filter((m) => m.file in FROZEN)
      .filter((m) => {
        const was = FROZEN[m.file];
        return was !== undefined && (m.statements > was.statements || m.functions > was.functions);
      });

    expect(grown).toEqual([]);
  });

  it("drops a file from the frozen list once it fits", () => {
    const fits = measured.filter((m) => m.file in FROZEN && !tooBig(m)).map((m) => m.file);

    expect(fits).toEqual([]);
  });

  it("keeps the frozen list honest: every path in it exists", () => {
    const known = new Set(measured.map((m) => m.file));
    const missing = Object.keys(FROZEN).filter((file) => !known.has(file));

    expect(missing).toEqual([]);
  });
});
