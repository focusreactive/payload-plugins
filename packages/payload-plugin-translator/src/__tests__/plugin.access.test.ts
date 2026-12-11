import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../plugin.js";
import { createSyncRunner } from "../server/modules/task-runner/sync-runner/index.js";
import type { TranslationProvider } from "../core/domain/translation-providers/index.js";
import { TranslatorConfigError } from "../core/errors/index.js";
import { fromJavaScript } from "../server/modules/plugin-config/__tests__/bootWith.js";

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };

const posts: CollectionConfig = {
  slug: "posts",
  fields: [{ name: "title", type: "text", localized: true }],
};

const baseConfig = () =>
  ({
    collections: [posts],
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  }) as unknown as Config;

const build = (extra: Record<string, unknown>) =>
  translatorPlugin(
    fromJavaScript<TranslatorPluginConfig>({
      collections: [posts],
      translationProvider: provider,
      runner: createSyncRunner(),
      modules: [],
      components: [],
      ...extra,
    })
  )(baseConfig());

const messageOf = async (extra: Record<string, unknown>): Promise<string> => {
  const error = await build(extra).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(TranslatorConfigError);
  return (error as Error).message;
};

describe("translatorPlugin — the endpoint access decision is not optional", () => {
  it.each([
    ["no access", {}],
    ["an empty access", { access: {} }],
    ["a translate that is a string", { access: { translate: "yes" } }],
    ["the shape this plugin used before the capabilities", { access: { check: () => true } }],
  ])("refuses %s before any route is built", async (_name, extra) => {
    const message = await messageOf(extra);

    expect(message).toContain("translate");
  });

  it("says where the other three rights went", async () => {
    const message = await messageOf({});

    expect(message).toContain("documentTranslation({ access })");
    for (const right of ["translateInBulk", "publish", "manageJobs"]) {
      expect(message).toContain(right);
    }
  });

  it("keeps the existing refusal for missing modules and components", async () => {
    const withoutModules = await messageOf({
      access: { translate: () => true },
      modules: undefined,
    });
    const withoutComponents = await messageOf({
      access: { translate: () => true },
      components: undefined,
    });

    for (const message of [withoutModules, withoutComponents]) {
      expect(message).toContain("`modules` and `components` are both required");
    }
  });

  it("builds with translate alone and no modules", async () => {
    await expect(build({ access: { translate: () => true } })).resolves.toBeTruthy();
  });
});
