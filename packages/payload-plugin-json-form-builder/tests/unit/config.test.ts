import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig } from "payload";
import { describe, expect, it } from "vitest";

import { jsonFormPlugin } from "../../src/plugin";
import { policy } from "../support/fixture";

const configWith = (options: unknown) =>
  buildConfig({
    secret: "json-form-config-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url: "file::memory:" } }),
    collections: [],
    plugins: [jsonFormPlugin(options as Parameters<typeof jsonFormPlugin>[0])],
  });

describe("the plugin's options", () => {
  it("require access", async () => {
    await expect(configWith({})).rejects.toThrow(/"access" option is required/u);
  });

  it("refuse the build option the capability replaces", async () => {
    await expect(
      configWith({ build: "admin", access: policy.plugins["json-form-builder"] })
    ).rejects.toThrow(/build capability/u);
  });

  it("refuse access on the plugin's global", async () => {
    await expect(
      configWith({
        global: { access: { read: () => true } },
        access: policy.plugins["json-form-builder"],
      })
    ).rejects.toThrow(/access comes from the policy/u);
  });

  it("leave the global's access to the policy, which must name it", async () => {
    const { "json-form": _, ...globals } = policy.globals;
    const config = await configWith({ access: policy.plugins["json-form-builder"] });

    await expect(withAccessPolicy({ ...policy, globals }, config)).rejects.toThrow(
      /globals\.json-form: no entry in the policy/u
    );
  });
});
