import { describe, expect, it } from "vitest";

import { TransportError } from "../../../translation-providers/shared/errors/index.js";
import { TranslatorBug } from "../TranslatorBug.js";
import { factsOf } from "../factsOf.js";

describe("factsOf", () => {
  it("returns the facts an error carries", () => {
    expect(factsOf(new TransportError("x", { facts: { status: 429 } }))).toEqual({ status: 429 });
  });

  it("gives {} for an error built without facts", () => {
    expect(new TranslatorBug("x").facts).toEqual({});
    expect(factsOf(new TranslatorBug("x"))).toEqual({});
  });

  it("finds the facts on a cause three levels down", () => {
    const deep = new TransportError("deep", { facts: { status: 503, requestId: "req_1" } });
    const outer = new TranslatorBug("outer", {
      cause: new Error("middle", { cause: new Error("inner", { cause: deep }) }),
    });
    expect(factsOf(outer)).toEqual({ status: 503, requestId: "req_1" });
  });

  it("finds the facts on a cause four levels down", () => {
    const deep = new TransportError("deep", { facts: { status: 500 } });
    let outer: Error = deep;
    for (let level = 0; level < 4; level += 1)
      outer = new Error(`level ${level}`, { cause: outer });
    expect(factsOf(outer)).toEqual({ status: 500 });
  });

  it("answers with the nearest facts when two levels carry some", () => {
    const inner = new TransportError("inner", { facts: { status: 500 } });
    const outer = new TransportError("outer", { cause: inner, facts: { status: 429 } });
    expect(factsOf(outer)).toEqual({ status: 429 });
  });

  it("skips a level whose facts are empty", () => {
    const inner = new TransportError("inner", { facts: { status: 500 } });
    const outer = new TransportError("outer", { cause: inner });
    expect(factsOf(outer)).toEqual({ status: 500 });
  });

  it("gives {} when the chain holds none", () => {
    const chain = new TranslatorBug("a", { cause: new Error("b", { cause: new Error("c") }) });
    expect(factsOf(chain)).toEqual({});
  });

  it("stops at a non-Error cause, even one that looks like it carries facts", () => {
    const outer = new TranslatorBug("a", { cause: { facts: { status: 429 } } });
    expect(factsOf(outer)).toEqual({});
  });

  it.each([null, undefined, "boom", 7, { facts: { status: 429 } }])("gives {} for %s", (value) => {
    expect(factsOf(value)).toEqual({});
  });
});
