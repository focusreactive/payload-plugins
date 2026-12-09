import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot } from "./bootWith.js";

const named = (name: string): TranslationModule => ({ name, setup: () => undefined });

describe("a hand-written module's name", () => {
  it.each([
    ["Audit", /one lowercase path segment/],
    ["@acme/audit", /one lowercase path segment/],
    ["a/b", /one lowercase path segment/],
    ["translator", /belong to the plugin/],
    ["translator:audit", /belong to the plugin/],
    ["run", /first segment of a built-in route/],
    ["jobs", /first segment of a built-in route/],
    ["glossary", /first segment of a built-in route/],
  ])("refuses %s", async (name, rule) => {
    const error = await boot({ modules: [named(name)] }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect((error as Error).message).toMatch(rule);
  });

  it.each(["audit", "terms", "acme-audit", "a1_b"])("accepts %s", async (name) => {
    await expect(boot({ modules: [named(name)] })).resolves.toBeDefined();
  });

  it("refuses a setup that returns a promise", async () => {
    const asynchronous: TranslationModule = {
      name: "audit",
      setup: (async () => undefined) as never,
    };

    await expect(boot({ modules: [asynchronous] })).rejects.toThrow(/promise/);
  });
});
