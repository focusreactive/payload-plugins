import {
  sanitizeConfig,
  type Block,
  type CollectionConfig,
  type Config,
  type Field,
  type GlobalConfig,
  type Payload,
} from "payload";
import { describe, expect, it, vi } from "vitest";

import { withAutoTranslate } from "../auto-translate-config.js";
import { AUTO_TRANSLATE_CUSTOM_KEY } from "../core/domain/auto-translate/index.js";
import { translateDocumentControl } from "../composition/components/translateDocumentControl.js";
import { boot } from "../server/modules/plugin-config/__tests__/bootWith.js";

type Hooks = Record<string, readonly unknown[] | undefined>;

type ConfigLike = {
  slug: string;
  fields: Field[];
  hooks?: Hooks;
  custom?: Record<string, unknown>;
};

const featureBlock = (slug: string): Block => ({
  slug,
  fields: [
    { name: "title", type: "text", localized: true },
    { name: "url", type: "text" },
    { name: "points", type: "array", fields: [{ name: "text", type: "text", localized: true }] },
  ],
});

/**
 * The block shared inside one document is what makes Payload store a localized field once; nothing
 * is shared between documents.
 */
const fieldsOf = (slug: string): { fields: Field[]; blocks: Block[] } => {
  const shared = featureBlock(`${slug}-shared`);
  const referenced = featureBlock(`${slug}-referenced`);
  return {
    blocks: [referenced],
    fields: [
      { name: "title", type: "text", localized: true },
      {
        name: "items",
        type: "array",
        localized: true,
        fields: [
          { name: "label", type: "text", localized: true },
          { name: "href", type: "text" },
        ],
      },
      { name: "localizedSections", type: "blocks", localized: true, blocks: [shared] },
      { name: "sharedSections", type: "blocks", blocks: [shared] },
      {
        name: "byReference",
        type: "blocks",
        localized: true,
        blocks: [],
        blockReferences: [referenced.slug],
      },
      { name: "seo", type: "group", localized: true, fields: [{ name: "meta", type: "text" }] },
    ],
  };
};

const world = () => {
  const forCollection = fieldsOf("kind-collection");
  const forGlobal = fieldsOf("kind-global");
  const collection: CollectionConfig = { slug: "kind-collection", fields: forCollection.fields };
  const global: GlobalConfig = { slug: "kind-global", fields: forGlobal.fields };
  return { collection, global, blocks: [...forCollection.blocks, ...forGlobal.blocks] };
};

const without = (fields: Field[]): Field[] => {
  return fields.filter((field) => field.type !== "ui");
};

const normalised = (value: unknown, slug: string): string => {
  const text = JSON.stringify(value, (_key, part: unknown) => {
    if (typeof part === "function") return "[function]";
    return part;
  });
  return text.replaceAll(slug, "<doc>");
};

const hookCounts = (config: ConfigLike): Record<string, number> => {
  return Object.fromEntries(
    Object.entries(config.hooks ?? {}).map(([event, hooks]) => [event, hooks?.length ?? 0])
  );
};

const marked = (config: ConfigLike) => {
  return (config.hooks?.afterChange ?? []).filter((hook) => {
    return (hook as { __translatorAutoTranslate?: boolean }).__translatorAutoTranslate;
  }).length;
};

const COLLECTION_ONLY_HOOKS = new Set(["afterDelete"]);

const slotPaths = (entries: unknown): string[] => {
  return ((entries ?? []) as { path: string }[]).map(({ path }) => path);
};

const booted = async (autoTranslate = false) => {
  const { collection, global, blocks } = world();
  const wrapped = {
    collection: autoTranslate ? withAutoTranslate(collection, { targets: ["de"] }) : collection,
    global: autoTranslate ? withAutoTranslate(global, { targets: ["de"] }) : global,
  };
  const config = await boot({
    collections: [wrapped.collection],
    globals: [wrapped.global],
    components: [translateDocumentControl()],
    host: { secret: "test-secret", collections: [collection], globals: [global], blocks },
  });
  const collectionOut = (config.collections ?? []).find(({ slug }) => slug === collection.slug);
  const globalOut = (config.globals ?? []).find(({ slug }) => slug === global.slug);
  if (!collectionOut || !globalOut) throw new Error("the plugin dropped a document");
  return { config, collectionOut, globalOut };
};

describe("a global gets what a collection gets", () => {
  it("has the same stored field tree, hidden row links included", async () => {
    const { collectionOut, globalOut } = await booted();

    expect(normalised(without(globalOut.fields), "kind-global")).toBe(
      normalised(without(collectionOut.fields), "kind-collection")
    );
    expect(normalised(collectionOut.fields, "kind-collection")).toContain("translatorKitSource");
  });

  it("has the same hooks per event, apart from what only a collection can have", async () => {
    const { collectionOut, globalOut } = await booted();

    const ofCollection = Object.fromEntries(
      Object.entries(hookCounts(collectionOut)).filter(
        ([event]) => !COLLECTION_ONLY_HOOKS.has(event)
      )
    );
    expect(hookCounts(globalOut)).toEqual(ofCollection);
  });

  it("has the same plugin keys in `custom`", async () => {
    const { collectionOut, globalOut } = await booted();

    expect(Object.keys(globalOut.custom ?? {}).sort()).toEqual(
      Object.keys(collectionOut.custom ?? {}).sort()
    );
  });

  it("holds the same control in the slot beside the document's own, each in its own place", async () => {
    const { collectionOut, globalOut } = await booted();

    const onCollection = slotPaths(collectionOut.admin?.components?.edit?.beforeDocumentControls);
    const onGlobal = slotPaths(globalOut.admin?.components?.elements?.beforeDocumentControls);

    expect(onCollection).toHaveLength(1);
    expect(onGlobal).toEqual(onCollection);
    expect(globalOut.admin?.components).not.toHaveProperty("edit");
  });

  it("corrects what Payload stores once the same way, naming the same leaves", async () => {
    const { config } = await booted();
    const sanitized = await sanitizeConfig(config as Config);
    const warn = vi.fn<(message: string) => void>();
    const payload = { config: sanitized, logger: { warn, error: vi.fn() } };

    await sanitized.onInit?.(payload as unknown as Payload);

    const message = warn.mock.calls[0]?.[0] ?? "";
    const paths = (slug: string) => {
      return (message.match(new RegExp(`${slug}[\\w.-]*`, "gu")) ?? [])
        .map((path) => path.replaceAll(slug, "<doc>"))
        .sort();
    };
    expect(paths("kind-collection").length).toBeGreaterThan(0);
    expect(paths("kind-global")).toEqual(paths("kind-collection"));
  });

  describe("once both opt into auto-translate", () => {
    it("has the same hooks per event, the auto-translate hook among them", async () => {
      const { collectionOut, globalOut } = await booted(true);
      const withoutIt = await booted();

      const ofCollection = Object.fromEntries(
        Object.entries(hookCounts(collectionOut)).filter(
          ([event]) => !COLLECTION_ONLY_HOOKS.has(event)
        )
      );
      expect(hookCounts(globalOut)).toEqual(ofCollection);
      expect(hookCounts(globalOut).afterChange).toBe(
        (hookCounts(withoutIt.globalOut).afterChange ?? 0) + 1
      );
    });

    it("marks the auto-translate hook on both", async () => {
      const { collectionOut, globalOut } = await booted(true);

      expect([marked(collectionOut), marked(globalOut)]).toEqual([1, 1]);
    });

    it("has the same plugin keys in `custom`, the auto-translate rule among them", async () => {
      const { collectionOut, globalOut } = await booted(true);

      expect(Object.keys(globalOut.custom ?? {}).sort()).toEqual(
        Object.keys(collectionOut.custom ?? {}).sort()
      );
      expect(globalOut.custom).toHaveProperty(AUTO_TRANSLATE_CUSTOM_KEY);
    });
  });
});
