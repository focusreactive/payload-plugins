import { describe, expect, it } from "vitest";

import { TranslatorBug } from "../../../errors/TranslatorBug.js";
import type { IdPath } from "../../../domain/content-projection/idPath.js";
import type { TranslatableValue } from "../../../domain/translation-providers/index.js";
import type { CallPlan } from "../CallPlan.types.js";
import { planCalls } from "../planCalls.js";
import { weigh } from "../weigh.js";

const at = (name: string): IdPath => {
  return name as IdPath;
};

const text = (body: string): TranslatableValue => {
  return { kind: "text", text: body };
};

type Fixture = { values: Record<number, TranslatableValue>; addressByIndex: IdPath[] };

const fixture = (...groups: [IdPath, string[]][]): Fixture => {
  const values: Record<number, TranslatableValue> = {};
  const addressByIndex: IdPath[] = [];
  let index = 0;
  for (const [address, texts] of groups) {
    for (const body of texts) {
      values[index] = text(body);
      addressByIndex.push(address);
      index += 1;
    }
  }
  return { values, addressByIndex };
};

const plan = (
  f: Fixture,
  maxCharacters: number,
  maxEntries = Number.POSITIVE_INFINITY
): CallPlan => {
  return planCalls({
    values: f.values,
    addressByIndex: f.addressByIndex,
    budget: { maxCharacters, maxEntries },
    sourceLng: "en",
  });
};

const piecesOf = (p: CallPlan) => {
  return p.calls.flatMap((call) => call.values);
};

describe("planCalls", () => {
  it("sends everything in one call when it all fits", () => {
    const f = fixture([at("title"), ["alpha"]], [at("body"), ["beta"]]);
    const p = plan(f, 1000);

    expect(p.calls).toHaveLength(1);
    expect(p.tooLargeToSend).toEqual([]);
    expect(piecesOf(p).map((piece) => piece.textMapIndex)).toEqual([0, 1]);
  });

  it("loses and duplicates nothing", () => {
    const f = fixture(
      [at("title"), ["a".repeat(40)]],
      [at("body"), ["b".repeat(40), "c".repeat(40)]],
      [at("notes"), ["d".repeat(40)]]
    );
    const pieces = piecesOf(plan(f, 100));

    expect(pieces.map((piece) => piece.textMapIndex).sort((x, y) => x - y)).toEqual([0, 1, 2, 3]);
    expect(new Set(pieces.map((piece) => `${piece.textMapIndex}.${piece.partIndex}`)).size).toBe(
      pieces.length
    );
  });

  it("keeps every call inside both ceilings", () => {
    const f = fixture(
      [at("a"), ["x".repeat(30)]],
      [at("b"), ["y".repeat(30)]],
      [at("c"), ["z".repeat(30)]],
      [at("d"), ["w".repeat(30)]]
    );

    for (const call of plan(f, 70, 2).calls) {
      const total = call.values.reduce(
        (sum, piece) => {
          const w = weigh(piece.value);
          return { characters: sum.characters + w.characters, entries: sum.entries + w.entries };
        },
        { characters: 0, entries: 0 }
      );
      expect(total.characters).toBeLessThanOrEqual(70);
      expect(total.entries).toBeLessThanOrEqual(2);
    }
  });

  it("opens a new call on the entry ceiling even when characters are nowhere near it", () => {
    const f = fixture(
      [at("a"), ["one"]],
      [at("b"), ["two"]],
      [at("c"), ["six"]],
      [at("d"), ["ten"]]
    );
    const p = plan(f, 1000, 2);

    expect(p.calls).toHaveLength(2);
    expect(p.calls.map((call) => call.values.length)).toEqual([2, 2]);
  });

  it("reports a value carrying more segments than the entry ceiling allows", () => {
    const value: TranslatableValue = {
      kind: "segments",
      segments: [
        { id: 0, text: "a" },
        { id: 1, text: null },
        { id: 2, text: null },
      ],
    };
    const p = planCalls({
      values: { 0: value },
      addressByIndex: [at("body")],
      budget: { maxCharacters: 1000, maxEntries: 2 },
      sourceLng: "en",
    });

    expect(p.tooLargeToSend).toEqual([0]);
    expect(p.calls).toEqual([]);
  });

  it("keeps one leaf's values together when the group fits", () => {
    const f = fixture(
      [at("body"), ["a".repeat(30), "b".repeat(30)]],
      [at("notes"), ["c".repeat(30), "d".repeat(30)]]
    );
    const p = plan(f, 70);

    expect(p.calls).toHaveLength(2);
    expect(p.calls[0]?.values.map((piece) => piece.textMapIndex)).toEqual([0, 1]);
    expect(p.calls[1]?.values.map((piece) => piece.textMapIndex)).toEqual([2, 3]);
  });

  it("marks a whole value as one part of one", () => {
    const f = fixture([at("title"), ["alpha"]]);
    const [piece] = piecesOf(plan(f, 1000));

    expect(piece).toMatchObject({ textMapIndex: 0, partIndex: 0, partCount: 1 });
  });

  it("cuts a value that alone exceeds the ceiling, numbering its parts", () => {
    const body = Array.from({ length: 10 }, (_, i) => `Sentence number ${i} here.`).join(" ");
    const f = fixture([at("body"), [body]]);
    const pieces = piecesOf(plan(f, 100));

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((piece) => piece.textMapIndex === 0)).toBe(true);
    expect(pieces.map((piece) => piece.partIndex)).toEqual(pieces.map((_, i) => i));
    expect(pieces.every((piece) => piece.partCount === pieces.length)).toBe(true);
  });

  it("reports a value no boundary could cut, and sends it to no call", () => {
    const f = fixture([at("title"), ["ok"]], [at("blob"), ["x".repeat(300)]]);
    const p = plan(f, 100);

    expect(p.tooLargeToSend).toEqual([1]);
    expect(piecesOf(p).map((piece) => piece.textMapIndex)).toEqual([0]);
  });

  it("refuses a value map and an address list that disagree", () => {
    expect(() =>
      planCalls({
        values: { 0: text("a"), 1: text("b") },
        addressByIndex: [at("title")],
        budget: { maxCharacters: 1000, maxEntries: 1000 },
        sourceLng: "en",
      })
    ).toThrow(TranslatorBug);
  });

  it("plans nothing when there is nothing to send", () => {
    expect(plan({ values: {}, addressByIndex: [] }, 100)).toEqual({
      calls: [],
      tooLargeToSend: [],
    });
  });
});
