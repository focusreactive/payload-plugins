import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import { askGate } from "../askGate.js";

const req = { user: { id: "u1", _strategy: "local-jwt" } } as unknown as PayloadRequest;

const answering = (answer: unknown): TranslatorGate =>
  vi.fn().mockResolvedValue(answer) as unknown as TranslatorGate;

describe("askGate", () => {
  it("grants only on the literal true", async () => {
    await expect(askGate(answering(true), req)).resolves.toEqual({ kind: "granted" });
  });

  it.each([["yes"], [1], [false], [undefined], [null]])("refuses the answer %s", async (answer) => {
    await expect(askGate(answering(answer), req)).resolves.toEqual({ kind: "refused" });
  });

  it("reports a throwing gate with its cause", async () => {
    const cause = new Error("gate exploded");
    const gate: TranslatorGate = vi.fn().mockRejectedValue(cause);

    await expect(askGate(gate, req)).resolves.toEqual({ kind: "threw", cause });
  });

  it("reports a gate that throws synchronously the same way", async () => {
    const cause = new Error("sync");
    const gate: TranslatorGate = () => {
      throw cause;
    };

    await expect(askGate(gate, req)).resolves.toEqual({ kind: "threw", cause });
  });

  it("reports a framework navigation signal as a navigation signal, not as an answer", async () => {
    const cause = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;push;/x" });
    const gate: TranslatorGate = vi.fn().mockRejectedValue(cause);

    await expect(askGate(gate, req)).resolves.toEqual({ kind: "navigationSignal", cause });
  });

  it("hands the gate the request and the channel of its strategy", async () => {
    const gate = answering(true);

    await askGate(gate, req);

    expect(gate).toHaveBeenCalledWith({ req, channel: "session" });
  });

  it("names the channel of a request with no user as other", async () => {
    const gate = answering(true);
    const anonymous = {} as unknown as PayloadRequest;

    await askGate(gate, anonymous);

    expect(gate).toHaveBeenCalledWith({ req: anonymous, channel: "other" });
  });
});
