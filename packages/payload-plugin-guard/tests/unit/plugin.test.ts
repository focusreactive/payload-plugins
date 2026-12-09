import type { CollectionConfig, Config } from "payload";
import { describe, expect, it } from "vitest";

import { createGuardedPlugin, gate } from "../../src";

const keep = () => undefined;
const extra = () => undefined;

const logPlugin = createGuardedPlugin<{ overrides?: Partial<CollectionConfig> }, "read">({
  name: "log",
  capabilities: ["read"],
  owns: () => ({ collections: ["log-entries"] }),
  setup: ({ config, options, guard }) => ({
    ...config,
    collections: [
      guard.collection({
        slug: "log-entries",
        fields: [{ name: "message", type: "text" }],
        hooks: { afterChange: [keep] },
        overrides: options.overrides as never,
      }),
    ],
  }),
});

const read = gate(() => true);
const apply = async (overrides?: object) =>
  (await logPlugin({ access: { read }, overrides: overrides as never })({} as Config)) as Config;

describe("guard.collection overrides", () => {
  it("adds fields and concatenates hooks without removing the plugin's own", async () => {
    const config = await apply({
      fields: [{ name: "note", type: "text" }],
      hooks: { afterChange: [extra] },
      admin: { group: "Logs" },
    });
    const [collection] = config.collections ?? [];
    expect(collection?.fields.map((field) => ("name" in field ? field.name : ""))).toEqual([
      "message",
      "note",
    ]);
    expect(collection?.hooks?.afterChange).toEqual([keep, extra]);
    expect(collection?.admin?.group).toBe("Logs");
  });

  it("refuses overrides that set access or endpoints", async () => {
    await expect(apply({ access: { read: () => true } })).rejects.toThrow(/cannot set "access"/u);
    await expect(apply({ endpoints: [] })).rejects.toThrow(/cannot set "endpoints"/u);
  });

  it("refuses a plugin option without a gate for every capability", async () => {
    const plugin = logPlugin({ access: {} as never });
    await expect(plugin({} as Config)).rejects.toThrow(/access.read must be a gate/u);
  });

  it("reserves GET /capabilities for the guard's lookup", async () => {
    const reserved = createGuardedPlugin({
      name: "reserved",
      capabilities: ["read"],
      setup: ({ config, guard }) => {
        guard.endpoint({
          kind: "panel",
          capability: "read",
          method: "get",
          path: "/capabilities",
          handler: () => ({}),
        });
        return config;
      },
    });
    await expect(reserved({ access: { read } })({} as Config)).rejects.toThrow(/reserved/u);
  });

  it("refuses a plugin name that is not a plain path segment", async () => {
    const plugin = createGuardedPlugin({
      name: "users/login",
      capabilities: ["read"],
      setup: ({ config }) => config,
    });
    await expect(plugin({ access: { read } })({} as Config)).rejects.toThrow(/plugin name/u);
  });
});

describe("machine secrets", () => {
  const withSecret = (secret: string) =>
    createGuardedPlugin({
      name: "secrets",
      capabilities: [],
      setup: ({ config, guard }) => {
        guard.endpoint({
          kind: "machine",
          secret,
          method: "get",
          path: "/tick",
          handler: () => ({}),
        });
        return config;
      },
    })({ access: {} })({} as Config);

  it("refuses a short secret, and accepts a long one", async () => {
    await expect(withSecret("short")).rejects.toThrow(/secret must be at least 16 characters/u);
    await expect(withSecret("a-long-enough-secret")).resolves.toBeDefined();
  });
});
