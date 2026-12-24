import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect } from "vitest";

const run = promisify(execFile);

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");

export type Outcome = "passed" | "failed";
export type Reported = { status: Outcome; fullName: string };

/**
 * The kit's answer *is* a vitest run, so the only honest way to show that it fails a dishonest
 * implementation is to start one and read what it reported.
 */
export const reportedChecks = async (config: string): Promise<Reported[]> => {
  const directory = await mkdtemp(join(tmpdir(), "kit-claims-"));
  const outputFile = join(directory, "claims.json");

  try {
    const failure = await run(
      "bunx",
      ["vitest", "run", "--config", config, "--reporter=json", "--outputFile", outputFile],
      { cwd: PACKAGE }
    ).catch((thrown: unknown) => thrown);

    const report = await readFile(outputFile, "utf-8").catch((unreadable: unknown) => {
      throw new Error(
        `the fixture run wrote no report: ${String(unreadable)}\n${String((failure as { stderr?: string } | undefined)?.stderr ?? "")}`
      );
    });

    const files = (JSON.parse(report) as { testResults: { assertionResults: Reported[] }[] })
      .testResults;
    return files.flatMap((file) => file.assertionResults);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

/**
 * Keyed by the check's own title, so reordering the kit's checks does not rewrite a test.
 */
export const outcomesOf = (checks: Reported[], name: string): Record<string, Outcome> => {
  const mine = checks.filter((check) => check.fullName.startsWith(`${name} `));
  expect(mine.length, `the fixture reported nothing for "${name}"`).toBeGreaterThan(0);
  return Object.fromEntries(
    mine.map((check) => [check.fullName.slice(name.length + 1), check.status])
  );
};
