import { describe, expect, it, vi } from "vitest";

import { GuardedTargetExport } from "../../../../client/shared/ui/GuardedTarget/GuardedTarget.export.js";
import { resolveSettings } from "../../../../settings.js";
import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types.js";
import { translationLanguages } from "../../../features/_lib/index.js";
import { storeDouble } from "../../runs/__tests__/fixtures/runRecordStore.js";
import { PluginConfigBuilder } from "../PluginConfigBuilder.js";
import { setUpModules } from "../setUpModule.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import type { ModuleContext } from "../types.js";

const builderOver = (managed: { collections: string[]; globals: string[] }) => {
  return new PluginConfigBuilder({
    managed: { collections: new Set(managed.collections), globals: new Set(managed.globals) },
    settings: resolveSettings({}),
    access: { translate: () => true },
    taskRunnerFactory: {
      create: vi.fn(),
      capabilities: { stop: true, run: true },
      report: vi.fn(),
    },
    runRecordStoreFactory: () => storeDouble(),
    schemaMap: new Map(),
    translationProvider: { translate: vi.fn() },
    walk: translationLanguages(),
    guardedEntry: (source: GuardedTargetSource) => new GuardedTargetExport(source),
  });
};

const contextSeenBy = (managed: { collections: string[]; globals: string[] }): ModuleContext => {
  let seen: ModuleContext | undefined;
  const reader: TranslationModule = {
    name: "reader",
    setup: (ctx) => {
      seen = ctx;
    },
  };
  setUpModules([reader], builderOver(managed));
  if (!seen) throw new Error("the module was not set up");
  return seen;
};

describe("ModuleContext.collections", () => {
  it("lists the collection slugs, and no global, when a global is managed", () => {
    const ctx = contextSeenBy({ collections: ["posts", "header"], globals: ["header", "footer"] });

    expect([...ctx.collections]).toEqual(["posts", "header"]);
  });

  it("is empty when only globals are managed", () => {
    const ctx = contextSeenBy({ collections: [], globals: ["footer"] });

    expect(ctx.collections).toEqual([]);
  });
});
