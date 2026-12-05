import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

const run = promisify(execFile);

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CONFIG = "src/testing/__tests__/fixtures/budgetClaims.vitest.config.ts";

const ENTRY_CEILING = "takes maxEntries values in one call";
const CHARACTER_CEILING = "takes maxCharacters of text in one value";
const SEGMENT_CEILING = "takes a paragraph of maxEntries segments";
const BOTH_CEILINGS = "takes both ceilings at once";

type Outcome = "passed" | "failed";
type Reported = { status: Outcome; fullName: string };

/**
 * The kit's answer *is* a vitest run, so the only honest way to show that it fails a dishonest
 * provider is to start one and read what it reported. The fixture declares seven providers, six of
 * them lying in a different way.
 */
const reportedChecks = async (): Promise<Reported[]> => {
  const directory = await mkdtemp(join(tmpdir(), "budget-claims-"));
  const outputFile = join(directory, "claims.json");

  try {
    const failure = await run(
      "bunx",
      ["vitest", "run", "--config", CONFIG, "--reporter=json", "--outputFile", outputFile],
      {
        cwd: PACKAGE,
      }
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

describe("assertCallBudgetIsHonest, run against providers that lie", () => {
  let checks: Reported[] = [];

  beforeAll(async () => {
    checks = await reportedChecks();
  }, 120_000);

  /** Keyed by the check's own title, so reordering the kit's checks does not rewrite this test. */
  const outcomesOf = (provider: string): Record<string, Outcome> => {
    const mine = checks.filter((check) => check.fullName.startsWith(`${provider} `));
    expect(mine.length, `the fixture reported nothing for "${provider}"`).toBeGreaterThan(0);
    return Object.fromEntries(
      mine.map((check) => [check.fullName.slice(provider.length + 1), check.status])
    );
  };

  it("passes every check for a provider that survives what it declared", () => {
    expect(Object.values(outcomesOf("an honest provider"))).not.toContain("failed");
  });

  it("fails the entry-ceiling checks, and not the character one, when entries break it", () => {
    const outcomes = outcomesOf("a provider that breaks on the entry ceiling");

    expect(outcomes[ENTRY_CEILING]).toBe("failed");
    expect(outcomes[SEGMENT_CEILING]).toBe("failed");
    expect(outcomes[CHARACTER_CEILING]).toBe("passed");
  });

  it("fails the character-ceiling check, and not the entry one, when length breaks it", () => {
    const outcomes = outcomesOf("a provider that breaks on the character ceiling");

    expect(outcomes[CHARACTER_CEILING]).toBe("failed");
    expect(outcomes[BOTH_CEILINGS]).toBe("failed");
    expect(outcomes[ENTRY_CEILING]).toBe("passed");
  });

  it("fails every driving check when the reply comes back empty", () => {
    const outcomes = outcomesOf("a provider whose reply comes back empty");

    for (const title of [ENTRY_CEILING, CHARACTER_CEILING, SEGMENT_CEILING, BOTH_CEILINGS]) {
      expect(outcomes[title], title).toBe("failed");
    }
  });

  it("fails every driving check when the reply carries a key nobody sent", () => {
    const outcomes = outcomesOf("a provider that answers a key nobody sent");

    for (const title of [ENTRY_CEILING, CHARACTER_CEILING, SEGMENT_CEILING, BOTH_CEILINGS]) {
      expect(outcomes[title], title).toBe("failed");
    }
  });

  it("catches a provider that completes the call but drops values it was sent", () => {
    const outcomes = outcomesOf("a provider that quietly drops all but the first value");

    expect(outcomes[ENTRY_CEILING]).toBe("failed");
    expect(outcomes[BOTH_CEILINGS]).toBe("failed");
    expect(outcomes[CHARACTER_CEILING]).toBe("passed");
  });

  it("reaches a character ceiling that does not divide evenly by the entry ceiling", () => {
    const outcomes = outcomesOf("a provider that needs its character ceiling reached exactly");

    expect(outcomes[BOTH_CEILINGS]).toBe("passed");
  });

  it("reports a provider that declares nothing with one passing, named check", () => {
    const outcomes = outcomesOf("a provider that declares nothing");
    const [title, ...rest] = Object.keys(outcomes);

    expect(rest).toEqual([]);
    expect(title).toMatch(/declares no call budget/u);
    expect(outcomes[title ?? ""]).toBe("passed");
  });
});
