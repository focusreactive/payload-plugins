import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  type Block,
  type CollectionConfig,
  type Config,
  type Field,
  type Payload,
  sanitizeConfig,
} from "payload";

import { configureStoredOnce } from "../StoredOnce.wiring.js";
import {
  type FieldLike,
  projectFieldsToFieldLike,
} from "../../../../core/kernel/field-traversal/index.js";
import { sourceFingerprinter } from "../../../../core/domain/content-projection/sourceFingerprinter.js";
import { translatableFields } from "../../../../core/domain/content-projection/translatableFields.js";
import { DataReconciler } from "../../../../core/translation-pipeline/stages/data-reconciler/DataReconciler.js";
import { translationLanguages } from "../../../features/_lib/index.js";
import { collectionPresentation } from "../../../features/get-document-state/collectionPresentation.js";
import { documentTree } from "../../../features/get-document-state/documentTree.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import { titleSharedByBlockAndLocalizedGroup } from "./fixtures/titleSharedByBlockAndLocalizedGroup.js";

const quote: Block = {
  slug: "quote",
  fields: [{ name: "text", type: "textarea", localized: true }],
};

const quotes: CollectionConfig = {
  slug: "quotes",
  fields: [
    { name: "localizedSections", type: "blocks", localized: true, blocks: [quote] },
    { name: "sharedSections", type: "blocks", blocks: [quote] },
  ],
};

const items: Field = {
  name: "items",
  type: "array",
  localized: true,
  fields: [{ name: "label", type: "text", localized: true }],
};

const boxed: CollectionConfig = {
  slug: "boxed",
  fields: [{ name: "box", type: "group", localized: true, fields: [items] }],
};

const flat: CollectionConfig = { slug: "flat", fields: [items] };

const correctedCopy = async (
  collections: CollectionConfig[],
  blocks: Block[] = []
): Promise<CollectionSchemaMap> => {
  const copy: CollectionSchemaMap = new Map(
    collections.map((collection) => [
      collection.slug,
      projectFieldsToFieldLike(collection.fields, blocks),
    ])
  );
  const config = configureStoredOnce(copy, {
    collections: new Set(copy.keys()),
    globals: new Set(),
  })({
    collections,
    blocks,
    localization: { defaultLocale: "en", locales: ["en", "de"] },
  } as Config);
  const sanitized = await sanitizeConfig(config);
  await sanitized.onInit?.({
    config: sanitized,
    logger: { warn: vi.fn(), error: vi.fn() },
  } as unknown as Payload);
  return copy;
};

const doc = (shared: string, localized: string): Record<string, unknown> => {
  return {
    localizedSections: [{ id: "l1", blockType: "quote", text: localized }],
    sharedSections: [{ id: "s1", blockType: "quote", text: shared }],
  };
};

const selects = (addresses: readonly string[], list: string): boolean => {
  return addresses.some((address) => address.startsWith(`${list}.`));
};

type TreeNode = { address?: string; children?: readonly TreeNode[] };

const leafAddresses = (nodes: readonly TreeNode[]): string[] => {
  return nodes.flatMap((node) => {
    if (node.children) return leafAddresses(node.children);
    return node.address ? [node.address] : [];
  });
};

describe("every reader agrees with a copy the stored-once step corrected", () => {
  let copy: CollectionSchemaMap;
  let schema: FieldLike[];

  beforeAll(async () => {
    copy = await correctedCopy([quotes]);
    schema = copy.get("quotes") ?? [];
  });

  it("the source fingerprint ignores the shared quote and follows the localized one", () => {
    const fingerprintOf = sourceFingerprinter(copy, translationLanguages());
    const before = fingerprintOf(
      { kind: "collection", collection: "quotes", id: "1" },
      doc("Shared", "Own")
    );

    expect(
      fingerprintOf(
        { kind: "collection", collection: "quotes", id: "1" },
        doc("Shared, edited", "Own")
      )
    ).toEqual(before);
    expect(
      fingerprintOf(
        { kind: "collection", collection: "quotes", id: "1" },
        doc("Shared", "Own, edited")
      )
    ).not.toEqual(before);
  });

  it("the document state holds the localized quote and not the shared one", () => {
    const tree = documentTree({
      document: doc("Shared", "Own"),
      schema,
      presentation: collectionPresentation({ fields: quotes.fields }),
    });
    const leaves = leafAddresses(tree as readonly TreeNode[]);

    expect(selects(leaves, "localizedSections")).toBe(true);
    expect(selects(leaves, "sharedSections")).toBe(false);
  });

  it("the document walk selects the localized quote and not the shared one", () => {
    const addresses = translatableFields(doc("Shared", "Own"), schema, translationLanguages()).map(
      (field) => field.address
    );

    expect(selects(addresses, "localizedSections")).toBe(true);
    expect(selects(addresses, "sharedSections")).toBe(false);
  });

  it("the reconcile walk plans a reused list as shared rows, not per-locale rows", async () => {
    const lists = await correctedCopy([boxed, flat]);
    const reconciled = new DataReconciler(lists.get("flat") ?? []).reconcileRun(
      { items: [{ id: "r1", label: "One" }] },
      {},
      { selection: "all", mode: "rebuild", unlinkedLists: "skip", answers: {} }
    );

    expect(reconciled.insertedRows).toEqual([]);
    expect(reconciled.data.items).toEqual([{ id: "r1", label: "One" }]);
  });
});

const page = (shared: string, localized: string): Record<string, unknown> => {
  return {
    sections: [{ id: "s1", blockType: "cta", title: shared }],
    localizedSections: [{ id: "l1", blockType: "cta", title: localized }],
  };
};

describe("every reader agrees with a copy corrected through a block reference", () => {
  let copy: CollectionSchemaMap;

  beforeAll(async () => {
    const { blocks, collections } = titleSharedByBlockAndLocalizedGroup();
    copy = await correctedCopy(collections, blocks);
  });

  it("trace: the source fingerprint ignores the shared use of the config block", () => {
    const fingerprintOf = sourceFingerprinter(copy, translationLanguages());
    const before = fingerprintOf(
      { kind: "collection", collection: "pages", id: "1" },
      page("Shared", "Own")
    );

    expect(
      fingerprintOf(
        { kind: "collection", collection: "pages", id: "1" },
        page("Shared, edited", "Own")
      )
    ).toEqual(before);
    expect(
      fingerprintOf(
        { kind: "collection", collection: "pages", id: "1" },
        page("Shared", "Own, edited")
      )
    ).not.toEqual(before);
  });

  it("trace: the document walk selects only the localized use of the config block", () => {
    const addresses = translatableFields(
      page("Shared", "Own"),
      copy.get("pages") ?? [],
      translationLanguages()
    ).map((field) => field.address);

    expect(selects(addresses, "localizedSections")).toBe(true);
    expect(selects(addresses, "sections")).toBe(false);
  });
});
