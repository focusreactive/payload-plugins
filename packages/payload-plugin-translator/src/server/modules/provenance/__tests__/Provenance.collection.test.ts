import { describe, it, expect } from "vitest";
import type { CollectionConfig } from "payload";

import type { TranslatorGuard } from "../../../shared/access/index.js";
import {
  makeProvenanceCollection as make,
  registerProvenanceCollection,
  DEFAULT_PROVENANCE_SLUG,
} from "../Provenance.collection.js";
import type { ManagedCollectionsConfig } from "../Provenance.shapes.js";

const guard = { collection: (definition: unknown) => definition } as unknown as TranslatorGuard;
const makeProvenanceCollection = (slug?: string) =>
  make(guard, slug) as CollectionConfig & { locked?: string[] };

describe("makeProvenanceCollection", () => {
  it("defaults to the translator-provenance slug", () => {
    expect(DEFAULT_PROVENANCE_SLUG).toBe("translator-provenance");
    expect(makeProvenanceCollection().slug).toBe("translator-provenance");
  });

  it("honours a slug override", () => {
    expect(makeProvenanceCollection("custom-provenance").slug).toBe("custom-provenance");
  });

  it("is created through the guard with every write locked to the plugin", () => {
    expect(makeProvenanceCollection().locked).toEqual(["create", "update", "delete"]);
    expect(makeProvenanceCollection().access).toBeUndefined();
  });

  it("is hidden from the admin UI", () => {
    expect(makeProvenanceCollection().admin?.hidden).toBe(true);
  });

  it("declares all provenance fields with portable types", () => {
    const collection = makeProvenanceCollection();
    const byName = new Map(
      collection.fields
        .filter((f): f is typeof f & { name: string } => "name" in f)
        .map((f) => [f.name, f.type])
    );
    expect(byName.get("collectionSlug")).toBe("text");
    expect(byName.get("documentId")).toBe("text");
    expect(byName.get("targetLocale")).toBe("text");
    expect(byName.get("sourceLocale")).toBe("text");
    expect(byName.get("sourceFingerprint")).toBe("text");
    expect(byName.get("translatedAt")).toBe("date");
    expect(byName.get("dismissedFingerprint")).toBe("text");
  });

  it("has a composite unique index on the upsert key", () => {
    const collection = makeProvenanceCollection();
    const composite = collection.indexes?.find(
      (idx) => idx.fields.length === 3 && idx.fields.includes("collectionSlug")
    );
    expect(composite).toBeDefined();
    expect(composite?.fields).toEqual(["collectionSlug", "documentId", "targetLocale"]);
    expect(composite?.unique).toBe(true);
  });
});

describe("registerProvenanceCollection", () => {
  it("adds the sidecar collection", () => {
    const host: ManagedCollectionsConfig = { collections: [{ slug: "posts" }] };
    registerProvenanceCollection(host, guard, "translator-provenance");
    expect(host.collections).toHaveLength(2);
    const sidecar = host.collections![1];
    expect(sidecar.slug).toBe("translator-provenance");
  });

  it("initialises collections when the host has none", () => {
    const host: ManagedCollectionsConfig = {};
    registerProvenanceCollection(host, guard, "my-provenance");
    expect(host.collections![0].slug).toBe("my-provenance");
  });
});
