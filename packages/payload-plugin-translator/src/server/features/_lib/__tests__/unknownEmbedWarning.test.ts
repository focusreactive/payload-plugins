import type { Config, Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import { unknownEmbedWarning } from "../unknownEmbedWarning.js";

const booted = async (warning: ReturnType<typeof unknownEmbedWarning>) => {
  const warn = vi.fn();
  const config = warning.configure({} as Config);
  await config.onInit?.({ logger: { warn } } as unknown as Payload);
  return warn;
};

describe("the warning about an embed the plugin was not told about", () => {
  it("names the block once, however often a walk meets it", async () => {
    const warning = unknownEmbedWarning();
    const warn = await booted(warning);

    warning.report("glossaryTerm");
    warning.report("glossaryTerm");

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatchObject({ block: "glossaryTerm" });
  });

  it("names each unknown block on its own", async () => {
    const warning = unknownEmbedWarning();
    const warn = await booted(warning);

    warning.report("glossaryTerm");
    warning.report("callout");

    expect(warn.mock.calls.map(([entry]) => entry.block)).toEqual(["glossaryTerm", "callout"]);
  });

  it("keeps the host's own onInit", async () => {
    const hostInit = vi.fn();
    const config = unknownEmbedWarning().configure({ onInit: hostInit } as unknown as Config);

    await config.onInit?.({ logger: { warn: vi.fn() } } as unknown as Payload);

    expect(hostInit).toHaveBeenCalledTimes(1);
  });
});
