import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { holdsCapability } from "../holdsCapability.js";
import type { TranslatorAccess } from "../types.js";

const req = { user: { id: "u1", _strategy: "local-jwt" } } as unknown as PayloadRequest;

const answering = (answer: unknown): TranslatorAccess => {
  return {
    translate: vi.fn().mockResolvedValue(answer),
    translateInBulk: vi.fn().mockResolvedValue(answer),
    publish: vi.fn().mockResolvedValue(answer),
    manageJobs: vi.fn().mockResolvedValue(answer),
  };
};

describe("asking a host about one capability", () => {
  it("asks the gate that was named and no other", async () => {
    const access = answering(true);

    await holdsCapability(access, req, "publish");

    expect(access.publish).toHaveBeenCalledWith({ req, channel: "session" });
    expect(access.translate).not.toHaveBeenCalled();
    expect(access.manageJobs).not.toHaveBeenCalled();
  });

  it("takes only an exact yes for an answer", async () => {
    expect(await holdsCapability(answering(true), req, "manageJobs")).toBe(true);
    for (const truthy of ["yes", 1, {}]) {
      expect(await holdsCapability(answering(truthy), req, "manageJobs")).toBe(false);
    }
  });

  it("reads a gate that throws as a refusal rather than failing the request", async () => {
    const access = answering(true);
    access.publish = vi.fn().mockRejectedValue(new Error("the host's gate exploded"));

    expect(await holdsCapability(access, req, "publish")).toBe(false);
  });

  it("lets a framework's navigation out rather than swallowing it", async () => {
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/",
    });
    const access = answering(true);
    access.manageJobs = vi.fn().mockRejectedValue(navigating);

    await expect(holdsCapability(access, req, "manageJobs")).rejects.toBe(navigating);
  });
});
