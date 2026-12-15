import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import type { ModuleContext } from "../types.js";

import { boot, everyoneInDocuments } from "./bootWith.js";

describe("the built-in modules", () => {
  it("carry exactly a name, rights and a refusing setup, frozen, with no symbol", () => {
    const subject = documentTranslation({ access: everyoneInDocuments });

    expect(Reflect.ownKeys(subject)).toEqual(["name", "rights", "setup"]);
    expect(Object.isFrozen(subject)).toBe(true);
    expect(Object.isFrozen(subject.rights)).toBe(true);
    expect(Reflect.ownKeys(subject.rights ?? {})).toEqual([
      "translateInBulk",
      "publish",
      "manageJobs",
    ]);
  });

  it("keep fieldTranslation to a name and a refusing setup", () => {
    expect(Reflect.ownKeys(fieldTranslation())).toEqual(["name", "setup"]);
  });

  it("make two calls with different gates two independent modules", () => {
    const refusing = { ...everyoneInDocuments, publish: () => false };

    const first = documentTranslation({ access: everyoneInDocuments });
    const second = documentTranslation({ access: refusing });

    expect(first).not.toBe(second);
    expect(first.rights?.publish).toBe(everyoneInDocuments.publish);
    expect(second.rights?.publish).toBe(refusing.publish);
  });

  it("refuse two of them listed together as a duplicate name", async () => {
    await expect(
      boot({
        modules: [
          documentTranslation({ access: everyoneInDocuments }),
          documentTranslation({ access: everyoneInDocuments }),
        ],
      })
    ).rejects.toThrow(/two modules? .*name/iu);
  });

  it("refuse a spread that keeps the name", async () => {
    await expect(
      boot({
        modules: [{ ...documentTranslation({ access: everyoneInDocuments }) }, fieldTranslation()],
      })
    ).rejects.toThrow(/copied/u);
  });

  it("refuse a renamed spread through the copied setup", async () => {
    const renamed: TranslationModule = {
      ...documentTranslation({ access: everyoneInDocuments }),
      name: "x-audit",
    };

    await expect(boot({ modules: [renamed] })).rejects.toThrow(/copied/u);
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
      modules: [
        {
          name: "audit",
          setup: (ctx) => {
            seen = ctx;
          },
        },
      ],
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
