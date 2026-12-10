import { describe, expect, it } from "vitest";

import { managedDocumentsOf, managedSetOf } from "../managedDocuments.js";
import {
  collectionHeader,
  collectionPosts,
  globalFooter,
  globalHeader,
  managedBoth,
  sourceWithBothKinds,
} from "./managedSource.js";

describe("managedDocumentsOf", () => {
  it("yields a collection and a global of the same slug as two entries", () => {
    const entries = managedDocumentsOf(sourceWithBothKinds, managedBoth);
    const headers = entries.filter((entry) => entry.slug === "header");
    expect(headers.map((entry) => entry.kind).sort()).toEqual(["collection", "global"]);
  });

  it("yields the host's own objects, not copies", () => {
    const entries = managedDocumentsOf(sourceWithBothKinds, managedBoth);
    const configs = entries.map((entry) => entry.config);
    expect(configs).toContain(collectionHeader);
    expect(configs).toContain(globalHeader);
    expect(configs).toContain(collectionPosts);
    expect(configs).toContain(globalFooter);
  });

  it("yields nothing, and does not throw, for a managed slug absent from the source", () => {
    const entries = managedDocumentsOf(sourceWithBothKinds, managedBoth);
    expect(entries.map((entry) => entry.slug)).not.toContain("ghost");
    expect(entries.map((entry) => entry.slug)).not.toContain("missing");
  });

  it("leaves out a global of the source that is not managed", () => {
    const entries = managedDocumentsOf(sourceWithBothKinds, managedBoth);
    expect(entries.map((entry) => entry.slug)).not.toContain("settings");
    expect(entries).toHaveLength(4);
  });

  it("reads a source that holds one kind only", () => {
    const entries = managedDocumentsOf({ collections: [collectionPosts] }, managedBoth);
    expect(entries.map((entry) => entry.kind)).toEqual(["collection"]);
  });

  it("reads a source holding neither key", () => {
    expect(managedDocumentsOf({}, managedBoth)).toEqual([]);
  });
});

describe("managedSetOf", () => {
  it("collects the slugs of each kind", () => {
    const managed = managedSetOf({
      collections: [{ slug: "posts" }, { slug: "header" }],
      globals: [{ slug: "header" }, { slug: "header" }],
    });
    expect([...managed.collections].sort()).toEqual(["header", "posts"]);
    expect([...managed.globals]).toEqual(["header"]);
  });

  it("leaves globals empty when the options carry none", () => {
    const managed = managedSetOf({ collections: [{ slug: "posts" }] });
    expect(managed.globals.size).toBe(0);
  });
});
