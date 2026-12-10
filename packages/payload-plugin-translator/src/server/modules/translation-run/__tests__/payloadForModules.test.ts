import { describe, expect, it, vi } from "vitest";
import type { Payload } from "payload";

import { payloadForModules } from "../payloadForModules.js";
import type { RunTarget } from "../TranslationRun.interface.js";
import { ModuleWroteTheRunsOwnDocument } from "../ModuleWroteTheRunsOwnDocument.js";

const target: RunTarget = {
  document: { kind: "collection", collection: "posts", id: "d1" },
  sourceLocale: "en",
  targetLocale: "de",
};

function realPayload() {
  return {
    create: vi.fn().mockResolvedValue({ id: "x" }),
    update: vi.fn().mockResolvedValue({ id: "x" }),
    delete: vi.fn().mockResolvedValue({ id: "x" }),
    duplicate: vi.fn().mockResolvedValue({ id: "x" }),
    restoreVersion: vi.fn().mockResolvedValue({ id: "x" }),
    updateGlobal: vi.fn().mockResolvedValue({}),
    restoreGlobalVersion: vi.fn().mockResolvedValue({}),
    findByID: vi.fn().mockResolvedValue({ id: "d1" }),
    config: { serverURL: "http://localhost" },
  } as unknown as Payload;
}

describe("payloadForModules — what a chain module may do with the run's own document", () => {
  const writes = [
    ["create", (p: Payload) => p.create({ collection: "posts" } as never)],
    ["update", (p: Payload) => p.update({ collection: "posts" } as never)],
    ["delete", (p: Payload) => p.delete({ collection: "posts" } as never)],
    ["duplicate", (p: Payload) => p.duplicate({ collection: "posts" } as never)],
    ["restoreVersion", (p: Payload) => p.restoreVersion({ collection: "posts" } as never)],
  ] as const;

  it.each(writes)(
    "refuses `%s` on the collection the run is translating",
    async (operation, write) => {
      const real = realPayload();

      await expect(write(payloadForModules(real, target))).rejects.toBeInstanceOf(
        ModuleWroteTheRunsOwnDocument
      );
      expect(real[operation]).not.toHaveBeenCalled();
    }
  );

  it("lets a write to any other collection through", async () => {
    const real = realPayload();

    await payloadForModules(real, target).update({ collection: "provenance" } as never);

    expect(real.update).toHaveBeenCalled();
  });

  it("leaves reads alone, including of the document under translation", async () => {
    const real = realPayload();

    await payloadForModules(real, target).findByID({ collection: "posts", id: "d1" } as never);

    expect(real.findByID).toHaveBeenCalled();
  });

  it("keeps everything it does not guard reachable", () => {
    const real = realPayload();

    expect(payloadForModules(real, target).config.serverURL).toBe("http://localhost");
  });

  it("is marked to propagate, so a run inside a transaction stops rather than carries on", () => {
    expect(new ModuleWroteTheRunsOwnDocument("update", target.document).mustPropagate).toBe(true);
  });
});

describe("payloadForModules — a run on a global", () => {
  const globalRun: RunTarget = {
    document: { kind: "global", global: "header" },
    sourceLocale: "en",
    targetLocale: "de",
  };

  it.each([
    ["updateGlobal", (p: Payload) => p.updateGlobal({ slug: "header" } as never)],
    ["restoreGlobalVersion", (p: Payload) => p.restoreGlobalVersion({ slug: "header" } as never)],
  ] as const)("refuses `%s` on the global the run is translating", async (operation, write) => {
    const real = realPayload();

    await expect(write(payloadForModules(real, globalRun))).rejects.toBeInstanceOf(
      ModuleWroteTheRunsOwnDocument
    );
    expect(real[operation]).not.toHaveBeenCalled();
  });

  it("lets `update` on a collection of the same slug through", async () => {
    const real = realPayload();

    await payloadForModules(real, globalRun).update({ collection: "header" } as never);

    expect(real.update).toHaveBeenCalled();
  });

  it("lets `updateGlobal` on another global through", async () => {
    const real = realPayload();

    await payloadForModules(real, globalRun).updateGlobal({ slug: "footer" } as never);

    expect(real.updateGlobal).toHaveBeenCalled();
  });
});

describe("payloadForModules — a run on a collection document of a shared slug", () => {
  const sharedSlugRun: RunTarget = {
    document: { kind: "collection", collection: "header", id: "a" },
    sourceLocale: "en",
    targetLocale: "de",
  };

  it("refuses `update` on that collection, as it always did", async () => {
    const real = realPayload();

    await expect(
      payloadForModules(real, sharedSlugRun).update({ collection: "header" } as never)
    ).rejects.toBeInstanceOf(ModuleWroteTheRunsOwnDocument);
  });

  it("lets `updateGlobal` on the global of the same slug through", async () => {
    const real = realPayload();

    await payloadForModules(real, sharedSlugRun).updateGlobal({ slug: "header" } as never);

    expect(real.updateGlobal).toHaveBeenCalled();
  });
});
