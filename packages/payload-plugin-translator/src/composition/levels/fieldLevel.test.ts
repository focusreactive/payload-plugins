import { describe, it, expect, vi } from "vitest";
import type { CollectionSlug, Field } from "payload";

import type { CollectionSchemaMap } from "../../types/CollectionSchemaMap.js";
import type { TranslatorAccess, TranslatorGuard } from "../../server/shared/index.js";

import { resolveSettings } from "../../settings.js";
import { fieldLevel } from "./fieldLevel.js";
import type { LevelContext } from "../../server/modules/translation-levels/index.js";

const makeCtx = (): LevelContext => ({
  collections: [],
  settings: resolveSettings({}),
  access: {} as TranslatorAccess,
  taskRunnerFactory: { create: vi.fn() },
  schemaMap: new Map([
    ["posts" as CollectionSlug, [{ name: "title", type: "text" }] as Field[]],
  ]) as CollectionSchemaMap,
  translationProvider: { translate: vi.fn() },
  addRoutes: vi.fn(),
  addCollectionComponent: vi.fn(),
});

describe("fieldLevel", () => {
  it("contributes the single field-translation endpoint and no collection component", () => {
    const ctx = makeCtx();
    fieldLevel().extend(ctx);

    expect(ctx.addRoutes).toHaveBeenCalledTimes(1);
    const [[key, register]] = (ctx.addRoutes as ReturnType<typeof vi.fn>).mock.calls;
    const endpoint = vi.fn();
    register({ endpoint } as unknown as TranslatorGuard);

    expect(key).toBe("field-translation-api");
    expect(endpoint).toHaveBeenCalledTimes(1);
    expect(endpoint.mock.calls[0][0]).toMatchObject({
      method: "post",
      path: "/field",
      capability: "translate",
    });
    expect(ctx.addCollectionComponent).not.toHaveBeenCalled();
  });
});
