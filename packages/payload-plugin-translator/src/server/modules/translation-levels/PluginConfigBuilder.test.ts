import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config } from "payload";

import type { TranslatorAccess, TranslatorGuard } from "../../shared/access/index.js";

import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";

import { resolveSettings } from "../../../settings.js";
import { PluginConfigBuilder } from "./PluginConfigBuilder.js";

const deps = (collections: Array<{ slug: string }> = []) => ({
  collections: collections as unknown as CollectionConfig[],
  settings: resolveSettings({}),
  access: {} as TranslatorAccess,
  taskRunnerFactory: { create: vi.fn() },
  schemaMap: new Map(),
  translationProvider: { translate: vi.fn() },
});

const GUARD = { endpoint: vi.fn() } as unknown as TranslatorGuard;

const component = (path: string) => ({ path }) as unknown as RawPayloadComponentExport;

describe("PluginConfigBuilder", () => {
  it("registers a route bundle once, however many levels contribute it", () => {
    const builder = new PluginConfigBuilder(deps());
    const documentApi = vi.fn();
    const fieldApi = vi.fn();
    builder.addRoutes("document-translation-api", documentApi);
    builder.addRoutes("document-translation-api", vi.fn());
    builder.addRoutes("field-translation-api", fieldApi);

    builder.applyTo({} as Config, GUARD);

    expect(documentApi).toHaveBeenCalledExactlyOnceWith(GUARD);
    expect(fieldApi).toHaveBeenCalledExactlyOnceWith(GUARD);
  });

  it("attaches components only to managed collections, on the right slot", () => {
    const builder = new PluginConfigBuilder(deps([{ slug: "posts" }]));
    const doc = component("doc");
    const bulk = component("bulk");
    builder.addCollectionComponent("beforeDocumentControls", () => doc);
    builder.addCollectionComponent("beforeListTable", () => bulk);

    const config = {
      collections: [{ slug: "posts" }, { slug: "other" }],
    } as unknown as Config;
    builder.applyTo(config, GUARD);

    const posts = config.collections![0] as Record<string, any>;
    const other = config.collections![1] as Record<string, any>;
    expect(posts.admin.components.edit.beforeDocumentControls).toEqual([doc]);
    expect(posts.admin.components.beforeListTable).toEqual([bulk]);
    expect(other.admin).toBeUndefined(); // unmanaged collection untouched
  });

  it("deduplicates a collection component declared twice for the same slot + path (duplicate level)", () => {
    const builder = new PluginConfigBuilder(deps([{ slug: "posts" }]));
    // Two documentLevel()-style registrations: distinct `make` closures, same slot + component path.
    builder.addCollectionComponent("beforeDocumentControls", () => component("doc"));
    builder.addCollectionComponent("beforeDocumentControls", () => component("doc"));

    const config = { collections: [{ slug: "posts" }] } as unknown as Config;
    builder.applyTo(config, GUARD);

    const posts = config.collections![0] as Record<string, any>;
    expect(posts.admin.components.edit.beforeDocumentControls).toHaveLength(1); // one control, not two
  });

  it("keeps distinct components on the same slot when their paths differ", () => {
    const builder = new PluginConfigBuilder(deps([{ slug: "posts" }]));
    builder.addCollectionComponent("beforeDocumentControls", () => component("a"));
    builder.addCollectionComponent("beforeDocumentControls", () => component("b"));

    const config = { collections: [{ slug: "posts" }] } as unknown as Config;
    builder.applyTo(config, GUARD);

    const posts = config.collections![0] as Record<string, any>;
    expect(posts.admin.components.edit.beforeDocumentControls).toHaveLength(2);
  });

  it("dedups per (slot + path): the same path on different slots is not collapsed", () => {
    const builder = new PluginConfigBuilder(deps([{ slug: "posts" }]));
    builder.addCollectionComponent("beforeDocumentControls", () => component("x"));
    builder.addCollectionComponent("beforeListTable", () => component("x"));

    const config = { collections: [{ slug: "posts" }] } as unknown as Config;
    builder.applyTo(config, GUARD);

    const posts = config.collections![0] as Record<string, any>;
    expect(posts.admin.components.edit.beforeDocumentControls).toHaveLength(1);
    expect(posts.admin.components.beforeListTable).toHaveLength(1);
  });

  it("registers admin providers into config.admin.components.providers", () => {
    const builder = new PluginConfigBuilder(deps());
    const provider = component("cache");
    builder.addAdminProvider(provider);

    const config = {} as Config;
    builder.applyTo(config, GUARD);

    expect(config.admin?.components?.providers).toEqual([provider]);
  });

  it("applies config modifiers in registration order", () => {
    const builder = new PluginConfigBuilder(deps());
    const order: string[] = [];
    builder.addConfigModifier((c) => {
      order.push("first");
      return c;
    });
    builder.addConfigModifier((c) => {
      order.push("second");
      return c;
    });

    builder.applyTo({} as Config, GUARD);

    expect(order).toEqual(["first", "second"]);
  });

  it("threads a fresh config returned by a modifier through every later write", () => {
    const builder = new PluginConfigBuilder(deps());
    const fresh = {} as Config;
    builder.addConfigModifier(() => fresh); // runner-style: returns a brand-new object
    builder.addAdminProvider(component("cache"));

    const original = {} as Config;
    const result = builder.applyTo(original, GUARD);

    expect(result).toBe(fresh);
    expect(fresh.admin?.components?.providers).toHaveLength(1); // landed on the fresh config
    expect(original.admin).toBeUndefined(); // not on the original
  });
});
