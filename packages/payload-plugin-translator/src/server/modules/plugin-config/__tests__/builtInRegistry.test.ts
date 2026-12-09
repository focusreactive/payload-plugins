import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import type { ModuleContext } from "../types.js";

import { boot } from "./bootWith.js";

describe("the built-in modules", () => {
  it("carry exactly a name, rights and a refusing setup, frozen, with no symbol", () => {
    const subject = documentTranslation();

    expect(Reflect.ownKeys(subject)).toEqual(["name", "rights", "setup"]);
    expect(Object.isFrozen(subject)).toBe(true);
  });

  it("refuse a spread that keeps the name", async () => {
    await expect(
      boot({ modules: [{ ...documentTranslation() }, fieldTranslation()] })
    ).rejects.toThrow(/copied/);
  });

  it("refuse a renamed spread through the copied setup", async () => {
    const renamed: TranslationModule = { ...documentTranslation(), name: "x-audit" };

    await expect(boot({ modules: [renamed] })).rejects.toThrow(/copied/);
  });

  it("refuse a module in the translator space the registry did not mint", async () => {
    const forged: TranslationModule = { name: "translator:audit", setup: () => undefined };

    await expect(boot({ modules: [forged] })).rejects.toBeInstanceOf(TranslatorConfigError);
  });
});

describe("what a hand-written module's setup receives", () => {
  const seeing = async (basePath?: string): Promise<ModuleContext> => {
    let seen: ModuleContext | undefined;
    await boot({
      ...(basePath === undefined ? {} : { basePath }),
      modules: [{ name: "audit", setup: (ctx) => void (seen = ctx) }],
    });
    return seen!;
  };

  it("has exactly four own keys", async () => {
    expect(
      Reflect.ownKeys(await seeing())
        .map(String)
        .sort()
    ).toEqual(["addRoute", "collections", "rightCheck", "settings"]);
  });

  it("holds the normalised basePath and the managed collections", async () => {
    const context = await seeing();

    expect(context.settings).toEqual({ basePath: "/translator" });
    expect(context.collections).toEqual(["posts"]);
  });

  it("keeps an empty basePath empty", async () => {
    expect((await seeing("")).settings).toEqual({ basePath: "" });
  });
});
