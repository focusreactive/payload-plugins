import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config } from "payload";

import { translatorPlugin, type TranslatorPluginConfig } from "../plugin.js";
import { createSyncRunner } from "../server/modules/task-runner/sync-runner/index.js";
import { TranslatorConfigError } from "../core/errors/index.js";
import type { TranslationProvider } from "../core/domain/translation-providers/index.js";

const provider: TranslationProvider = { translate: vi.fn().mockResolvedValue({}) };

const collection = (slug: string): CollectionConfig => ({
  slug,
  fields: [{ name: "title", type: "text", localized: true }],
});

const build = (managed: CollectionConfig[]) => {
  const pluginConfig: TranslatorPluginConfig = {
    collections: managed,
    translationProvider: provider,
    runner: createSyncRunner(),
    access: { translate: () => true },
    modules: [],
    components: [],
  };
  const hostConfig = {
    collections: managed,
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as unknown as Config;

  return translatorPlugin(pluginConfig)(hostConfig);
};

describe("translatorPlugin — the slug prefix a global is stored under belongs to globals", () => {
  it("refuses a managed collection whose slug starts with it", async () => {
    const error = await build([collection("global:header")]).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect((error as Error).message).toContain("global:header");
  });

  it("accepts a collection called header", async () => {
    await expect(build([collection("header")])).resolves.toBeDefined();
  });

  it("accepts a collection whose slug only contains the word", async () => {
    await expect(build([collection("globals"), collection("my-global")])).resolves.toBeDefined();
  });
});
