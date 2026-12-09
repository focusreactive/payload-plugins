import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { holdsGate } from "../holdsGate.js";
import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";

const req = { user: { id: "u1", _strategy: "local-jwt" } } as unknown as PayloadRequest;

const answering = (answer: unknown): TranslatorGate =>
  vi.fn().mockResolvedValue(answer) as unknown as TranslatorGate;

describe("holdsGate", () => {
  it("allows only on the literal true", async () => {
    await expect(holdsGate(answering(true), req)).resolves.toBe(true);
  });

  it("refuses a truthy answer that is not true", async () => {
    await expect(holdsGate(answering("yes"), req)).resolves.toBe(false);
  });

  it("refuses a false answer", async () => {
    await expect(holdsGate(answering(false), req)).resolves.toBe(false);
  });

  it("refuses when the gate throws, and says so rather than letting it out", async () => {
    const exploding: TranslatorGate = vi.fn().mockRejectedValue(new Error("gate exploded"));
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(holdsGate(exploding, req)).resolves.toBe(false);

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("lets a framework navigation signal through instead of reading it as an answer", async () => {
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/login;307;",
    });
    const gate: TranslatorGate = vi.fn().mockRejectedValue(navigating);

    await expect(holdsGate(gate, req)).rejects.toBe(navigating);
  });

  it("hands the gate the request and the channel the caller arrived on", async () => {
    const gate = answering(true);

    await holdsGate(gate, req);

    expect(gate).toHaveBeenCalledWith({ req, channel: "session" });
  });
});
