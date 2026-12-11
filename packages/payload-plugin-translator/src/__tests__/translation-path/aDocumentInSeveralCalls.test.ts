import { describe, expect, it } from "vitest";
import type { Field } from "payload";

import type {
  CallBudget,
  TranslationInput,
  TranslationOutput,
  TranslationProvider,
} from "../../core/domain/translation-providers/index.js";
import { translateContent } from "../../core/translation-pipeline/translateContent.js";
import type { CallPolicy } from "../../core/translation-pipeline/model/index.js";
import { translationLanguages } from "../../server/features/_lib/translationLanguages.js";
import { link, paragraph, richText, text } from "./fixtures/lexical.js";
import { everySelectableAddress } from "./fixtures/selection.js";
import { DEFAULT_LIST_POLICY } from "../../core/domain/row-pairing/index.js";

const schema: Field[] = [
  { name: "one", type: "text", localized: true },
  { name: "two", type: "text", localized: true },
  { name: "three", type: "text", localized: true },
];

const sourceData = { one: "first value", two: "second value", three: "third value" };

const shout = (input: TranslationInput): TranslationOutput => {
  const out: TranslationOutput = {};
  for (const [key, value] of Object.entries(input)) {
    out[Number(key)] =
      value.kind === "text"
        ? { kind: "text", text: value.text.toUpperCase() }
        : {
            kind: "segments",
            segments: value.segments.map((s) => ({ id: s.id, text: (s.text ?? "").toUpperCase() })),
          };
  }
  return out;
};

type Recorder = { provider: TranslationProvider; seen: TranslationInput[] };

const recording = (
  callBudget: CallBudget | undefined,
  answer: (input: TranslationInput) => Promise<TranslationOutput> = async (i) => shout(i)
): Recorder => {
  const seen: TranslationInput[] = [];
  const provider: TranslationProvider = {
    ...(callBudget ? { capabilities: { callBudget } } : {}),
    translate: async (input) => {
      seen.push(structuredClone(input) as TranslationInput);
      return await answer(input);
    },
  };
  return { provider, seen };
};

const run = (
  provider: TranslationProvider,
  callPolicy: CallPolicy,
  data: Record<string, unknown> = sourceData,
  fields: Field[] = schema
) => {
  return translateContent({
    schema: fields,
    sourceData: data,
    sourceLng: "en",
    targetLng: "de",
    document: { kind: "collection", collection: "docs", id: "1" },
    translationProvider: provider,
    selection: everySelectableAddress(data, fields),
    ...translationLanguages(),
    lists: DEFAULT_LIST_POLICY,
    callPolicy,
  });
};

describe("a budget a provider declares is parsed before anything is sent", () => {
  it("refuses a ceiling that is not a positive finite number", async () => {
    const { provider, seen } = recording({ maxCharacters: 0, maxEntries: 5 });

    await expect(run(provider, { mode: "split", concurrency: 4 })).rejects.toThrow(
      /must be a positive finite number/u
    );
    expect(seen).toHaveLength(0);
  });
});

describe("a document that fits one call", () => {
  it("makes exactly one call carrying every value in index order", async () => {
    const { provider, seen } = recording(undefined);

    await run(provider, { mode: "split", concurrency: 4 });

    expect(seen).toHaveLength(1);
    expect(seen[0]).toEqual({
      0: { kind: "text", text: "first value" },
      1: { kind: "text", text: "second value" },
      2: { kind: "text", text: "third value" },
    });
  });

  it("makes one call under a single policy however small the declared budget", async () => {
    const { provider, seen } = recording({ maxCharacters: 5, maxEntries: 1 });

    await run(provider, { mode: "single" });

    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0] ?? {})).toHaveLength(3);
  });
});

describe("a document larger than one call", () => {
  it("is divided, and still comes back whole", async () => {
    const { provider, seen } = recording({ maxCharacters: 20, maxEntries: 1 });

    const result = await run(provider, { mode: "split", concurrency: 2 });

    expect(seen).toHaveLength(3);
    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData).toMatchObject({
      one: "FIRST VALUE",
      two: "SECOND VALUE",
      three: "THIRD VALUE",
    });
    expect(result.leaves.every((leaf) => leaf.answered)).toBe(true);
  });

  it("fails the whole run when one call fails, and reports it as ours", async () => {
    const { provider } = recording({ maxCharacters: 20, maxEntries: 1 }, async (input) => {
      const only = Object.values(input)[0];
      if (only?.kind === "text" && only.text === "second value") {
        throw Object.assign(new Error("the provider gave up"), { code: "transport" });
      }
      return shout(input);
    });

    await expect(run(provider, { mode: "split", concurrency: 2 })).rejects.toThrow();
  });

  it("writes the document when one call answered nothing and another answered", async () => {
    const empty = Object.assign(new Error("the reply answered none of the keys"), {
      code: "key-set-mismatch",
    });
    const { provider } = recording({ maxCharacters: 20, maxEntries: 1 }, async (input) => {
      const only = Object.values(input)[0];
      if (only?.kind === "text" && only.text === "second value") throw empty;
      return shout(input);
    });

    const result = await run(provider, { mode: "split", concurrency: 2 });

    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData).toMatchObject({
      one: "FIRST VALUE",
      two: "second value",
      three: "THIRD VALUE",
    });
  });

  it("fails the run with the provider's own error when nothing at all assembled", async () => {
    const empty = Object.assign(new Error("the reply answered none of the keys"), {
      code: "key-set-mismatch",
    });
    const { provider } = recording({ maxCharacters: 20, maxEntries: 1 }, async () => {
      throw empty;
    });

    const thrown = await run(provider, { mode: "split", concurrency: 2 }).catch(
      (error: unknown) => error
    );

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as { code?: string }).code).toBe("key-set-mismatch");
    expect((thrown as { cause?: unknown }).cause).toBe(empty);
  });
});

describe("a value no boundary can divide", () => {
  const unbreakable = "x".repeat(300);
  const oneField: Field[] = [{ name: "one", type: "text", localized: true }];

  it("says the value is too large rather than blaming the provider", async () => {
    const { provider } = recording({ maxCharacters: 50, maxEntries: 10 });

    const result = await run(
      provider,
      { mode: "split", concurrency: 2 },
      { one: unbreakable },
      oneField
    );

    expect(result.sent).toBe(true);
    if (!result.sent) return;
    const [leaf] = result.leaves;
    expect(leaf?.answered).toBe(false);
    if (leaf?.answered !== false) return;
    expect(leaf.failures.map((failure) => failure.code)).toEqual(["too-long"]);
  });

  it("names the measured size and the budget", async () => {
    const { provider } = recording({ maxCharacters: 50, maxEntries: 10 });

    const result = await run(
      provider,
      { mode: "split", concurrency: 2 },
      { one: unbreakable },
      oneField
    );

    if (!result.sent) throw new Error("the run sent nothing");
    const [leaf] = result.leaves;
    if (leaf?.answered !== false) throw new Error("the leaf was answered");
    expect(leaf.failures[0]?.message).toMatch(/300/u);
    expect(leaf.failures[0]?.message).toMatch(/50/u);
  });

  it("translates and writes everything around it, and never sends it", async () => {
    const { provider, seen } = recording({ maxCharacters: 50, maxEntries: 10 });

    const result = await run(
      provider,
      { mode: "split", concurrency: 2 },
      {
        one: "first value",
        two: unbreakable,
        three: "third value",
      }
    );

    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData).toMatchObject({
      one: "FIRST VALUE",
      two: unbreakable,
      three: "THIRD VALUE",
    });
    const sentTexts = seen.flatMap((input) =>
      Object.values(input).map((value) => (value.kind === "text" ? value.text : ""))
    );
    expect(sentTexts).not.toContain(unbreakable);
  });

  it("says the same of a paragraph whose formatting runs it may not divide", async () => {
    const paragraphs = richText([
      paragraph([
        text("x".repeat(40)),
        link("https://example.test", [text("y".repeat(40))]),
        text("z".repeat(40)),
      ]),
    ]);
    const fields: Field[] = [{ name: "body", type: "richText", localized: true }];
    const { provider, seen } = recording({ maxCharacters: 50, maxEntries: 10 });

    const result = await run(
      provider,
      { mode: "split", concurrency: 2 },
      { body: paragraphs },
      fields
    );

    expect(seen).toEqual([]);
    expect(result.sent).toBe(true);
    if (!result.sent) return;
    const [leaf] = result.leaves;
    if (leaf?.answered !== false) throw new Error("the leaf was answered");
    expect(leaf.failures.map((failure) => failure.code)).toEqual(["too-long"]);
    expect(leaf.failures[0]?.message).toMatch(/could not be divided to fit/u);
  });

  it("writes an unchanged document when every value is too large", async () => {
    const { provider, seen } = recording({ maxCharacters: 50, maxEntries: 10 });

    const result = await run(
      provider,
      { mode: "split", concurrency: 2 },
      { one: unbreakable },
      oneField
    );

    expect(seen).toEqual([]);
    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData.one).toBe(unbreakable);
  });
});

describe("a value larger than one call", () => {
  it("is cut, translated in pieces and rejoined into one leaf", async () => {
    const long = "Alpha beta gamma. Delta epsilon zeta. Eta theta iota. Kappa lambda mu.";
    const fields: Field[] = [{ name: "one", type: "text", localized: true }];
    const { provider, seen } = recording({ maxCharacters: 25, maxEntries: 10 });

    const result = await run(provider, { mode: "split", concurrency: 2 }, { one: long }, fields);

    expect(seen.length).toBeGreaterThan(1);
    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData.one).toBe(long.toUpperCase());
    expect(result.leaves).toHaveLength(1);
    expect(result.leaves[0]?.answered).toBe(true);
  });

  it("keeps a cut value in its source language when one of its parts came back empty", async () => {
    const long = "Alpha beta gamma. Delta epsilon zeta. Eta theta iota. Kappa lambda mu.";
    const fields: Field[] = [{ name: "one", type: "text", localized: true }];
    let calls = 0;
    const { provider } = recording({ maxCharacters: 25, maxEntries: 10 }, async (input) => {
      calls += 1;
      if (calls === 2) return {};
      return shout(input);
    });

    const result = await run(provider, { mode: "split", concurrency: 1 }, { one: long }, fields);

    expect(result.sent).toBe(true);
    if (!result.sent) return;
    expect(result.translatedData.one).toBe(long);
    expect(result.leaves[0]?.answered).toBe(false);
  });
});
