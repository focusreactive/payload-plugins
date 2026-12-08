import { describe, it, expect, vi } from "vitest";
import type { CollectionConfig } from "payload";

import { TranslateDocumentExport } from "../../client/widgets/translate-document/index.js";
import { BulkDocumentTranslationDashboard } from "../../client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.export.js";

import { resolveSettings } from "../../settings.js";
import { documentLevel } from "./documentLevel.js";
import { collectionLevel } from "./collectionLevel.js";
import type { TranslatorAccess, TranslatorGuard } from "../../server/shared/index.js";
import type {
  CollectionAdminSlot,
  LevelContext,
} from "../../server/modules/translation-levels/index.js";

const registeredPaths = (ctx: LevelContext) => {
  const endpoint = vi.fn();
  const [[key, register]] = (ctx.addRoutes as ReturnType<typeof vi.fn>).mock.calls;
  register({ endpoint, tool: vi.fn(), skill: vi.fn() } as unknown as TranslatorGuard);
  return { key, paths: endpoint.mock.calls.map(([spec]) => `${spec.method} ${spec.path}`) };
};

const DOCUMENT_ROUTES = [
  "post /enqueue",
  "post /run",
  "delete /cancel",
  "delete /cancel-by-collection",
  "get /document/:collection_slug/:collection_id",
  "get /collection/:collection_slug",
  "get /stale/:collection_slug/:collection_id",
  "post /stale/dismiss",
];

const fakeCollection = {
  slug: "posts",
  fields: [],
} as unknown as CollectionConfig;

// Pull the make() callback handed to addCollectionComponent for the given slot.
const componentFor = (ctx: LevelContext, slot: CollectionAdminSlot) => {
  const call = (ctx.addCollectionComponent as ReturnType<typeof vi.fn>).mock.calls.find(
    (c) => c[0] === slot
  );
  return call?.[1](fakeCollection);
};

// Unit-level: a level's extend() should call the expected context primitives.
// The shared route bundle + component construction are covered elsewhere; here
// we only assert the wiring (which primitive, which slot).
const makeCtx = (): LevelContext => ({
  collections: [{ slug: "posts", fields: [] } as unknown as CollectionConfig],
  settings: resolveSettings({}),
  access: {} as TranslatorAccess,
  taskRunnerFactory: { create: vi.fn() },
  schemaMap: new Map(),
  translationProvider: { translate: vi.fn() },
  addRoutes: vi.fn(),
  addCollectionComponent: vi.fn(),
});

describe("documentLevel", () => {
  it("contributes the document-translation bundle + a beforeDocumentControls component", () => {
    const ctx = makeCtx();

    documentLevel().extend(ctx);

    expect(ctx.addRoutes).toHaveBeenCalledTimes(1);
    const { key, paths } = registeredPaths(ctx);
    expect(key).toBe("document-translation-api");
    expect(paths).toEqual(expect.arrayContaining(DOCUMENT_ROUTES));
    expect(paths).toHaveLength(DOCUMENT_ROUTES.length);
    expect(ctx.addCollectionComponent).toHaveBeenCalledWith(
      "beforeDocumentControls",
      expect.any(Function)
    );
    expect(componentFor(ctx, "beforeDocumentControls")).toBeInstanceOf(TranslateDocumentExport);
  });
});

describe("collectionLevel", () => {
  it("contributes the document-translation bundle + a beforeListTable component", () => {
    const ctx = makeCtx();

    collectionLevel().extend(ctx);

    expect(ctx.addRoutes).toHaveBeenCalledTimes(1);
    const { key, paths } = registeredPaths(ctx);
    expect(key).toBe("document-translation-api");
    expect(paths).toEqual(expect.arrayContaining(DOCUMENT_ROUTES));
    expect(paths).toHaveLength(DOCUMENT_ROUTES.length);
    expect(ctx.addCollectionComponent).toHaveBeenCalledWith(
      "beforeListTable",
      expect.any(Function)
    );
    expect(componentFor(ctx, "beforeListTable")).toBeInstanceOf(BulkDocumentTranslationDashboard);
  });
});
