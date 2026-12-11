import type { CollectionConfig, GlobalConfig } from "payload";
import { describe, expect, it } from "vitest";

import { storedKeyOf } from "../../../../core/domain/document-address/index.js";
import { schemaKeyOf } from "../schemaKeyOf.js";
import { schemaMapOf } from "../schemaMapOf.js";
import type { ManagedDocument } from "../ManagedDocuments.types.js";

type Document = ManagedDocument<CollectionConfig, GlobalConfig>;

const documents: [Document, Document] = [
  {
    kind: "collection",
    slug: "header",
    config: { slug: "header", fields: [{ type: "text", name: "c" }] },
  },
  {
    kind: "global",
    slug: "header",
    config: { slug: "header", fields: [{ type: "text", name: "g" }] },
  },
];

describe("the schema map of managed documents", () => {
  it("holds two entries for a collection and a global of one slug", () => {
    expect(schemaMapOf(documents, undefined).size).toBe(2);
  });

  it("finds a collection's fields under the collection's key and a global's under the global's", () => {
    const map = schemaMapOf(documents, undefined);

    const ofCollection = map.get(schemaKeyOf(documents[0]));
    const ofGlobal = map.get(schemaKeyOf(documents[1]));

    expect(JSON.stringify(ofCollection)).toContain('"c"');
    expect(JSON.stringify(ofCollection)).not.toContain('"g"');
    expect(JSON.stringify(ofGlobal)).toContain('"g"');
    expect(JSON.stringify(ofGlobal)).not.toContain('"c"');
  });

  it("keys a global by the slug its runs are stored under, and a collection by its bare slug", () => {
    expect(schemaKeyOf(documents[0])).toBe("header");
    expect(schemaKeyOf(documents[1])).toBe(storedKeyOf({ kind: "global", global: "header" }).slug);
  });
});
