import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { askTheGuard } from "../askTheGuard.js";
import type { TranslatorAccess } from "../types.js";

// Payload stamps the strategy on every authenticated user; a double without one is not a request.
const req = { user: { id: "u1", _strategy: "local-jwt" } } as unknown as PayloadRequest;

const answering = (answer: unknown): TranslatorAccess =>
  ({
    translate: vi.fn().mockResolvedValue(answer),
    translateInBulk: vi.fn().mockResolvedValue(answer),
    publish: vi.fn().mockResolvedValue(answer),
    manageJobs: vi.fn().mockResolvedValue(answer),
  }) as unknown as TranslatorAccess;

describe("askTheGuard", () => {
  it("allows only on the literal true", async () => {
    await expect(askTheGuard(answering(true), req, "enqueue")).resolves.toBe(true);
  });

  it("refuses a truthy answer that is not true", async () => {
    await expect(askTheGuard(answering("yes"), req, "enqueue")).resolves.toBe(false);
  });

  it("refuses a false answer", async () => {
    await expect(askTheGuard(answering(false), req, "enqueue")).resolves.toBe(false);
  });

  it("refuses when the guard throws, and says so rather than letting it out", async () => {
    const exploding = {
      check: vi.fn().mockRejectedValue(new Error("guard exploded")),
    } as unknown as TranslatorAccess;
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(askTheGuard(exploding, req, "enqueue")).resolves.toBe(false);

    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("lets a framework navigation signal through instead of reading it as an answer", async () => {
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/login;307;",
    });
    const guard = {
      translate: vi.fn().mockRejectedValue(navigating),
      translateInBulk: vi.fn().mockRejectedValue(navigating),
      publish: vi.fn().mockRejectedValue(navigating),
      manageJobs: vi.fn().mockRejectedValue(navigating),
    } as unknown as TranslatorAccess;

    await expect(askTheGuard(guard, req, "enqueue")).rejects.toBe(navigating);
  });

  it("hands the gate the request and the channel the caller arrived on", async () => {
    const guard = answering(true);

    await askTheGuard(guard, req, "dismiss-staleness");

    expect(guard.translate).toHaveBeenCalledWith({ req, channel: "session" });
  });
});
