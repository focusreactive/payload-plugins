import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "measure.ts");
const API_KEY = "sk-test-not-a-real-key";

const measure = (...argv: string[]): { status: number | null; stdout: string; stderr: string } => {
  const run = spawnSync("bun", ["--no-env-file", SCRIPT, ...argv], {
    env: { NODE_ENV: "test", PATH: process.env.PATH, OPENAI_API_KEY: API_KEY },
    encoding: "utf-8",
    timeout: 30_000,
  });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
};

describe("the measurement command, stopped before any model is called", () => {
  it("exits with 1 and prints the error with the key hidden when the error quotes the key", () => {
    const run = measure(`--${API_KEY}`);

    expect({
      status: run.status,
      keyShown: `${run.stdout}${run.stderr}`.includes(API_KEY),
      hidden: run.stderr.includes("[redacted]"),
    }).toEqual({ status: 1, keyShown: false, hidden: true });
  });

  it("exits with 1, naming the flag, when a flag names no model", () => {
    const run = measure("--models=");

    expect({ status: run.status, namesFlag: run.stderr.includes("--models") }).toEqual({
      status: 1,
      namesFlag: true,
    });
  });
});
