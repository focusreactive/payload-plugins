import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const STORE = join(dirname(fileURLToPath(import.meta.url)), "..", "store");
const SLICE_TYPE_FILE = "JobsStore.shapes.ts";
const REASON = /security-allow local-api:\s*\S/u;

type Violation = { line: number; call: string };

function violationsIn(source: string): Violation[] {
  const lines = source.split("\n");
  const names = [...source.matchAll(/\b(\w+)\s*:\s*JobsStore\b/gu)].map((found) => found[1]);
  const calls = names.map((name) => new RegExp(`\\b${name}\\.\\w+\\(`, "u"));
  const violations: Violation[] = [];
  lines.forEach((text, at) => {
    const call = calls.map((pattern) => pattern.exec(text)).find((found) => found !== null);
    if (call && !REASON.test(lines[at - 1] ?? "")) violations.push({ line: at + 1, call: call[0] });
  });
  return violations;
}

describe("every call through the JobsStore slice carries a reason", () => {
  it("passes a call with its reason on the line above", () => {
    const source = [
      "async function w(jobs: JobsStore) {",
      "  // security-allow local-api: narrowed to this plugin's own jobs",
      "  return jobs.update({});",
      "}",
    ].join("\n");

    expect(violationsIn(source)).toEqual([]);
  });

  it("fails a call with no reason line", () => {
    const source = ["async function w(jobs: JobsStore) {", "  return jobs.update({});", "}"].join(
      "\n"
    );

    expect(violationsIn(source)).toEqual([{ line: 2, call: "jobs.update(" }]);
  });

  it("fails a call whose reason is empty", () => {
    const source = [
      "async function w(jobs: JobsStore) {",
      "  // security-allow local-api:",
      "  return jobs.find({});",
      "}",
    ].join("\n");

    expect(violationsIn(source)).toEqual([{ line: 3, call: "jobs.find(" }]);
  });

  it("passes a file with no JobsStore value, whatever its other calls", () => {
    const source = "async function w(list: string[]) {\n  return list.find(Boolean);\n}";

    expect(violationsIn(source)).toEqual([]);
  });

  it("holds for every file of the store folder", () => {
    const files = readdirSync(STORE).filter(
      (name) => name.endsWith(".ts") && name !== SLICE_TYPE_FILE
    );
    const found = files.flatMap((name) => {
      return violationsIn(readFileSync(join(STORE, name), "utf-8")).map((v) => ({
        file: name,
        ...v,
      }));
    });

    expect(files).toContain("reopenJob.ts");
    expect(found).toEqual([]);
  });
});
