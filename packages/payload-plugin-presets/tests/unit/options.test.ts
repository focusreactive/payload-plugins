import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig } from "payload";
import { describe, expect, it } from "vitest";

import { presetsPlugin } from "../../src/plugin";
import { policy } from "../support/fixture";

const configWith = (options: unknown) =>
  buildConfig({
    secret: "presets-config-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url: "file::memory:" } }),
    collections: [{ slug: "media", upload: true, fields: [] }],
    plugins: [presetsPlugin(options as Parameters<typeof presetsPlugin>[0])],
  });

describe("the plugin's options", () => {
  it("require access", async () => {
    await expect(configWith({})).rejects.toThrow(/"access" option is required/u);
  });

  it("refuse access overrides on the presets collection", async () => {
    await expect(
      configWith({
        overrides: { access: { create: () => true } },
        access: policy.plugins["presets-plugin"],
      })
    ).rejects.toThrow(/overrides\.access is not accepted/u);
  });

  it("leave the collection's access to the policy, which must name it", async () => {
    const { presets: _, ...collections } = policy.collections;
    const config = await configWith({ access: policy.plugins["presets-plugin"] });

    await expect(withAccessPolicy({ ...policy, collections }, config)).rejects.toThrow(
      /collections\.presets: no entry in the policy/u
    );
  });
});
