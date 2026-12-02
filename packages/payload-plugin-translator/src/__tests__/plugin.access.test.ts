import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config } from "payload";

import { gate } from "@focus-reactive/payload-plugin-guard";

import { translatorPlugin } from "../plugin.js";
import { createSyncRunner } from "../server/modules/task-runner/sync-runner/index.js";
import type { TranslationProvider } from "../core/domain/translation-providers/index.js";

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
  translatorPlugin({
    collections: [posts],
    translationProvider: provider,
    runner: createSyncRunner(),
    ...extra,
  } as never)(baseConfig());

const anyone = gate(() => true);
const ACCESS = { translate: anyone, translateInBulk: anyone, publish: anyone, manageJobs: anyone };

describe("translatorPlugin - the access decision is not optional", () => {
  it("refuses to build a config when no access is given", async () => {
    await expect(build({})).rejects.toThrow(/"access" option is required/u);
  });

  it("refuses a capability left without a gate", async () => {
    const { manageJobs: _omitted, ...partial } = ACCESS;

    await expect(build({ access: partial })).rejects.toThrow(/access\.manageJobs must be a gate/u);
  });

  it("refuses a plain function where a gate is expected", async () => {
    await expect(build({ access: { ...ACCESS, translate: () => true } })).rejects.toThrow(
      /access\.translate must be a gate/u
    );
  });

  it("builds when every capability has a gate", async () => {
    await expect(build({ access: ACCESS })).resolves.toBeTruthy();
  });
});
