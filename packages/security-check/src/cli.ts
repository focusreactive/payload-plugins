import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  baselineOf,
  compare,
  type Comparison,
  pruned,
  readBaseline,
  writeBaseline,
} from "./baseline";
import { type Occurrence, RULES } from "./rules";
import { createScanner, type Workspace } from "./workspace";

type Mode = "check" | "update" | "write";

interface Result {
  workspace: Workspace;
  errors: string[];
  allowed: string[];
  remaining: Comparison["remaining"];
}

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const BASELINE_DIR = fileURLToPath(new URL("../baseline", import.meta.url));
const GUARD = "packages/payload-plugin-guard";
const APP_TEST_HARNESS = /\/src\/integration\//u;

const workspaces = (): Workspace[] =>
  ["packages", "apps"].flatMap((parent) =>
    readdirSync(join(ROOT, parent))
      .filter((name) => existsSync(join(ROOT, parent, name, "src")))
      .sort()
      .map((name) => {
        const key = `${parent}/${name}`;
        return {
          key,
          dir: join(ROOT, key),
          scope: { localApi: key !== GUARD, rawEndpoint: parent === "packages" && key !== GUARD },
          skip: parent === "apps" ? APP_TEST_HARNESS : undefined,
        };
      })
  );

const check = (workspace: Workspace, occurrences: Occurrence[], mode: Mode): Result => {
  const at = (occurrence: Occurrence) =>
    `${occurrence.rule} ${workspace.key}/${occurrence.file}:${occurrence.line}`;
  const violations = occurrences.filter((occurrence) => !occurrence.allow?.accepted);
  const path = join(BASELINE_DIR, `${workspace.key}.json`);
  if (mode === "write") {
    writeBaseline(path, baselineOf(violations));
  }
  const baseline = readBaseline(path);
  const { fresh, stale, remaining } = compare(violations, baseline);
  if (mode === "update" && stale.length > 0) {
    writeBaseline(path, pruned(baseline, stale));
  }
  return {
    workspace,
    remaining,
    allowed: occurrences.flatMap((occurrence) =>
      occurrence.allow?.accepted ? [`${at(occurrence)}: ${occurrence.allow.reason}`] : []
    ),
    errors: [
      ...fresh.map(
        (occurrence) =>
          `${at(occurrence)}: ${occurrence.code}${occurrence.allow ? " (the security-allow reason is shorter than 10 characters)" : ""}`
      ),
      ...(mode === "update" ? [] : stale).map(
        ({ rule, entry }) =>
          `${rule} ${workspace.key}: the baseline lists "${entry}", which is gone; run bun run check-security --update-baseline`
      ),
    ],
  };
};

const total = (result: Result) =>
  Object.values(result.remaining).reduce((sum, count) => sum + count, 0);

const report = (results: readonly Result[], seconds: string) => {
  const errors = results.flatMap((result) => result.errors);
  const allowed = results.flatMap((result) => result.allowed);
  const lines = [
    `Allowed exceptions (${allowed.length}):`,
    ...allowed.map((line) => `  ${line}`),
    "Baseline left to fix:",
    ...results
      .filter((result) => total(result) > 0)
      .map(
        (result) =>
          `  ${result.workspace.key}: ${total(result)} (${RULES.filter(
            (rule) => result.remaining[rule]
          )
            .map((rule) => `${rule} ${result.remaining[rule]}`)
            .join(", ")})`
      ),
    `Strict: ${results
      .filter((result) => total(result) === 0)
      .map((result) => result.workspace.key)
      .join(", ")}`,
    ...(errors.length > 0
      ? [
          `Violations not in the baseline (${errors.length}):`,
          ...errors.map((line) => `  ${line}`),
          'Fix them, or add "// security-allow <rule>: <reason of at least 10 characters>" on the line above.',
        ]
      : []),
    `check-security: ${errors.length === 0 ? "passed" : "failed"} in ${seconds}s`,
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
  return errors.length === 0;
};

const mode: Mode = process.argv.includes("--write-baseline")
  ? "write"
  : process.argv.includes("--update-baseline")
    ? "update"
    : "check";
const started = performance.now();
const scan = createScanner();
const results = workspaces().map((workspace) => check(workspace, scan(workspace), mode));
const passed = report(results, ((performance.now() - started) / 1000).toFixed(1));
process.exitCode = passed ? 0 : 1;
