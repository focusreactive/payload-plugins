import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig, Config, Endpoint } from "payload";

import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";

import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types.js";
import { GuardedTargetExport } from "../../../../client/shared/ui/GuardedTarget/GuardedTarget.export.js";
import { resolveSettings } from "../../../../settings.js";
import { RouteCutOff } from "../RouteCutOff.js";
import { PluginConfigBuilder } from "../PluginConfigBuilder.js";
import { TranslatorConfigError } from "../../../../core/errors/index.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { translationLanguages } from "../../../features/_lib/index.js";

const deps = (collections: Array<{ slug: string }> = []) => ({
  collections: collections as unknown as CollectionConfig[],
  settings: resolveSettings({}),
  access: {
    translate: () => true,
    translateInBulk: () => true,
    publish: () => true,
    manageJobs: () => true,
  },
  taskRunnerFactory: { create: vi.fn(), capabilities: { stop: true, run: true }, report: vi.fn() },
  runRecordStoreFactory: () => storeDouble(),
  schemaMap: new Map(),
  translationProvider: { translate: vi.fn() },
  walk: translationLanguages(),
  guardedEntry: (source: GuardedTargetSource) => new GuardedTargetExport(source),
});

const ep = (method: string, path: string): Endpoint =>
  ({ method, path, handler: vi.fn() }) as unknown as Endpoint;

const owner = { module: "translator:document-translation", builtIn: true };

const component = (path: string) => ({ path }) as unknown as RawPayloadComponentExport;

describe("PluginConfigBuilder", () => {
  it("refuses a second contribution of the same method + path", () => {
    const builder = new PluginConfigBuilder(deps());
    builder.addGuardedEndpoint(ep("post", "/translator/enqueue"), owner);
    builder.addGuardedEndpoint(ep("post", "/translator/run/:id"), owner);

    expect(() => builder.addGuardedEndpoint(ep("post", "/translator/enqueue"), owner)).toThrow(
      TranslatorConfigError
    );
  });

  it("refuses a path that some URL reaches on both routes", () => {
    const builder = new PluginConfigBuilder(deps());
    builder.addGuardedEndpoint(ep("get", "/translator/list-state/:collection_slug"), owner);

    expect(() => builder.addGuardedEndpoint(ep("get", "/translator/:x/:y"), owner)).toThrow(
      TranslatorConfigError
    );
  });

  it("keeps endpoints that differ in method or path", () => {
    const builder = new PluginConfigBuilder(deps());
    builder.addGuardedEndpoint(ep("post", "/translator/cancel"), owner);
    builder.addGuardedEndpoint(ep("delete", "/translator/cancel"), owner);

    const config = {} as Config;
    builder.applyTo(config);

    expect(config.endpoints).toHaveLength(2);
  });

  it("registers admin providers into config.admin.components.providers", () => {
    const builder = new PluginConfigBuilder(deps());
    const provider = component("cache");
    builder.addAdminProvider(() => provider);

    const config = {} as Config;
    builder.applyTo(config);

    expect(config.admin?.components?.providers).toEqual([provider]);
  });

  it("makes an admin provider from the config every modifier has written, and the plugin's own endpoints", () => {
    const builder = new PluginConfigBuilder(deps());
    const enqueue = ep("post", "/translator/enqueue");
    builder.addGuardedEndpoint(enqueue, owner);
    builder.addConfigModifier((config) => ({ ...config, custom: { written: true } }));
    const make = vi.fn().mockReturnValue(component("cache"));
    builder.addAdminProvider(make);

    builder.applyTo({ endpoints: [ep("get", "/host/own")] } as unknown as Config);

    expect(make).toHaveBeenCalledWith({
      config: expect.objectContaining({ custom: { written: true } }),
      endpoints: [enqueue],
      routeCutOff: expect.any(RouteCutOff),
    });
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

    builder.applyTo({} as Config);

    expect(order).toEqual(["first", "second"]);
  });

  it("does not re-add an endpoint already present in config.endpoints (keeps the existing one)", () => {
    const builder = new PluginConfigBuilder(deps());
    builder.addGuardedEndpoint(ep("post", "/translator/enqueue"), owner);

    const original = ep("post", "/translator/enqueue");
    const config = { endpoints: [original] } as unknown as Config;
    builder.applyTo(config);

    expect(config.endpoints).toHaveLength(1); // not duplicated
    expect(config.endpoints?.[0]).toBe(original); // the pre-existing route is kept, ours skipped
  });

  it("threads a fresh config returned by a modifier through every later write", () => {
    const builder = new PluginConfigBuilder(deps());
    const fresh = {} as Config;
    builder.addConfigModifier(() => fresh); // runner-style: returns a brand-new object
    builder.addAdminProvider(() => component("cache"));

    const original = {} as Config;
    const result = builder.applyTo(original);

    expect(result).toBe(fresh);
    expect(fresh.admin?.components?.providers).toHaveLength(1); // landed on the fresh config
    expect(original.admin).toBeUndefined(); // not on the original
  });
});
