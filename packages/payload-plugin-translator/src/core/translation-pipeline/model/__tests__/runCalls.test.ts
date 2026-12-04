import { describe, expect, it, vi } from "vitest";

import type {
  TranslationInput,
  TranslationOutput,
} from "../../../domain/translation-providers/index.js";
import type { CallPlan, PlannedCall } from "../CallPlan.types.js";
import { inputKeyedByPosition, runCalls } from "../runCalls.js";

const call = (...texts: string[]): PlannedCall => {
  return {
    values: texts.map((text, index) => ({
      textMapIndex: index,
      partIndex: 0,
      partCount: 1,
      value: { kind: "text" as const, text },
    })),
  };
};

const planOf = (count: number): CallPlan => {
  return {
    calls: Array.from({ length: count }, (_, i) => call(`call ${i}`)),
    tooLargeToSend: [],
  };
};

const echo = (input: TranslationInput): TranslationOutput => {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      Number(key),
      { kind: "text" as const, text: value.kind === "text" ? value.text.toUpperCase() : "" },
    ])
  );
};

const deferred = <T>() => {
  let settle!: (value: T) => void;
  let fail!: (reason: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    settle = resolve;
    fail = reject;
  });
  return { promise, settle, fail };
};

describe("inputKeyedByPosition", () => {
  it("keys a call by position, so two parts of one value do not collide", () => {
    const sameIndexTwice: PlannedCall = {
      values: [
        { textMapIndex: 7, partIndex: 0, partCount: 2, value: { kind: "text", text: "first" } },
        { textMapIndex: 7, partIndex: 1, partCount: 2, value: { kind: "text", text: "second" } },
      ],
    };

    expect(inputKeyedByPosition(sameIndexTwice)).toEqual({
      0: { kind: "text", text: "first" },
      1: { kind: "text", text: "second" },
    });
  });
});

describe("runCalls", () => {
  it("answers one slot per planned call, in plan order", async () => {
    const result = await runCalls({
      plan: planOf(3),
      concurrency: 2,
      translate: async (i) => echo(i),
    });

    expect(result.outputPerCall).toHaveLength(3);
    expect(result.outputPerCall[0]).toEqual({ 0: { kind: "text", text: "CALL 0" } });
    expect(result.outputPerCall[2]).toEqual({ 0: { kind: "text", text: "CALL 2" } });
    expect(result.firstEmptyReply).toBeUndefined();
  });

  it("runs no more than the cap at once", async () => {
    let inFlight = 0;
    let peak = 0;
    const translate = async (input: TranslationInput): Promise<TranslationOutput> => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return echo(input);
    };

    await runCalls({ plan: planOf(6), concurrency: 3, translate });

    expect(peak).toBe(3);
  });

  it("stops launching after the first failure", async () => {
    const translate = vi.fn(async (input: TranslationInput): Promise<TranslationOutput> => {
      const only = Object.values(input)[0];
      const text = only?.kind === "text" ? only.text : "";
      if (text === "call 1") throw new Error("the provider gave up");
      await new Promise((resolve) => setTimeout(resolve, 2));
      return echo(input);
    });

    await expect(runCalls({ plan: planOf(6), concurrency: 2, translate })).rejects.toThrow(
      "the provider gave up"
    );

    expect(translate.mock.calls.length).toBeLessThan(6);
  });

  it("awaits every started call before the failure surfaces", async () => {
    const slow = deferred<TranslationOutput>();
    let slowSettled = false;
    let rejectedAt: "before" | "after" | null = null;

    const translate = async (input: TranslationInput): Promise<TranslationOutput> => {
      const only = Object.values(input)[0];
      const text = only?.kind === "text" ? only.text : "";
      if (text === "call 0") {
        const answer = await slow.promise;
        slowSettled = true;
        return answer;
      }
      throw new Error("the fast one failed");
    };

    const running = runCalls({ plan: planOf(2), concurrency: 2, translate }).catch(() => {
      rejectedAt = slowSettled ? "after" : "before";
    });

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(rejectedAt).toBeNull();

    slow.settle({ 0: { kind: "text", text: "SLOW" } });
    await running;

    expect(rejectedAt).toBe("after");
  });

  it("holds a reply that assembled nothing aside instead of failing the run", async () => {
    const empty = Object.assign(new Error("the reply answered none of the keys"), {
      code: "key-set-mismatch",
    });
    const translate = async (input: TranslationInput): Promise<TranslationOutput> => {
      const only = Object.values(input)[0];
      if (only?.kind === "text" && only.text === "call 0") throw empty;
      return echo(input);
    };

    const result = await runCalls({ plan: planOf(2), concurrency: 2, translate });

    expect(result.outputPerCall[0]).toBeUndefined();
    expect(result.outputPerCall[1]).toEqual({ 0: { kind: "text", text: "CALL 1" } });
    expect(result.firstEmptyReply).toBe(empty);
  });

  it("keeps the first empty reply when several come back empty", async () => {
    const first = Object.assign(new Error("first empty"), { code: "key-set-mismatch" });
    const second = Object.assign(new Error("second empty"), { code: "key-set-mismatch" });
    const translate = async (input: TranslationInput): Promise<TranslationOutput> => {
      const only = Object.values(input)[0];
      throw only?.kind === "text" && only.text === "call 0" ? first : second;
    };

    const result = await runCalls({ plan: planOf(2), concurrency: 1, translate });

    expect(result.firstEmptyReply).toBe(first);
    expect(result.outputPerCall).toEqual([undefined, undefined]);
  });

  it("still uses one hand when the cap arrives as nonsense", async () => {
    const result = await runCalls({
      plan: planOf(2),
      concurrency: Number.NaN,
      translate: async (i) => echo(i),
    });

    expect(result.outputPerCall[0]).toEqual({ 0: { kind: "text", text: "CALL 0" } });
    expect(result.outputPerCall[1]).toEqual({ 0: { kind: "text", text: "CALL 1" } });
  });

  it("plans nothing, calls nothing", async () => {
    const translate = vi.fn();
    const result = await runCalls({
      plan: { calls: [], tooLargeToSend: [] },
      concurrency: 4,
      translate,
    });

    expect(translate).not.toHaveBeenCalled();
    expect(result.outputPerCall).toEqual([]);
  });
});
