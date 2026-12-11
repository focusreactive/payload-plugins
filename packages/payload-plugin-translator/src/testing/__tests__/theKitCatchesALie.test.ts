import { beforeAll, describe, expect, it } from "vitest";

import {
  outcomesOf as outcomesIn,
  reportedChecks,
  type Reported,
} from "./fixtures/reportedChecks.js";

const CONFIG = "src/testing/__tests__/fixtures/budgetClaims.vitest.config.ts";

const ENTRY_CEILING = "takes maxEntries values in one call";
const CHARACTER_CEILING = "takes maxCharacters of text in one value";
const SEGMENT_CEILING = "takes a paragraph of maxEntries segments";
const BOTH_CEILINGS = "takes both ceilings at once";

describe("assertCallBudgetIsHonest, run against providers that lie", () => {
  let checks: Reported[] = [];

  beforeAll(async () => {
    checks = await reportedChecks(CONFIG);
  }, 120_000);

  const outcomesOf = (provider: string) => outcomesIn(checks, provider);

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
