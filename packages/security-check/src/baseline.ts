import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { type Occurrence, RULES, type Rule } from "./rules";

export type Baseline = Partial<Record<Rule, string[]>>;

export interface Comparison {
  fresh: Occurrence[];
  stale: { rule: Rule; entry: string }[];
  remaining: Partial<Record<Rule, number>>;
}

export const fingerprint = (occurrence: Occurrence) => `${occurrence.file}: ${occurrence.code}`;

const withoutEmpty = (baseline: Baseline): Baseline =>
  Object.fromEntries(Object.entries(baseline).filter(([, entries]) => entries.length > 0));

export const readBaseline = (path: string): Baseline =>
  existsSync(path) ? (JSON.parse(readFileSync(path, "utf-8")) as Baseline) : {};

export const baselineOf = (violations: readonly Occurrence[]): Baseline =>
  withoutEmpty(
    Object.fromEntries(
      RULES.map((rule) => [
        rule,
        violations
          .filter((occurrence) => occurrence.rule === rule)
          .map(fingerprint)
          .sort(),
      ])
    )
  );

export const writeBaseline = (path: string, baseline: Baseline) => {
  if (Object.keys(baseline).length === 0) {
    rmSync(path, { force: true });
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`);
};

export const compare = (violations: readonly Occurrence[], baseline: Baseline): Comparison => {
  const left = new Map<string, number>();
  for (const rule of RULES) {
    for (const entry of baseline[rule] ?? []) {
      const key = `${rule}|${entry}`;
      left.set(key, (left.get(key) ?? 0) + 1);
    }
  }
  const fresh: Occurrence[] = [];
  const remaining: Partial<Record<Rule, number>> = {};
  for (const occurrence of violations) {
    const key = `${occurrence.rule}|${fingerprint(occurrence)}`;
    const count = left.get(key) ?? 0;
    if (count > 0) {
      left.set(key, count - 1);
      remaining[occurrence.rule] = (remaining[occurrence.rule] ?? 0) + 1;
    } else {
      fresh.push(occurrence);
    }
  }
  const stale = [...left].flatMap(([key, count]) => {
    const [rule, ...entry] = key.split("|");
    return Array.from({ length: count }, () => ({ rule: rule as Rule, entry: entry.join("|") }));
  });
  return { fresh, stale, remaining };
};

export const pruned = (baseline: Baseline, stale: Comparison["stale"]): Baseline => {
  const next: Baseline = structuredClone(baseline);
  for (const { rule, entry } of stale) {
    const entries = next[rule] ?? [];
    entries.splice(entries.indexOf(entry), 1);
  }
  return withoutEmpty(next);
};
