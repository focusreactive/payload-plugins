import { describe, expect, it } from "vitest";

import type { FieldLike } from "../../../kernel/field-traversal/types.js";
import { translationLanguages } from "../../../../server/features/_lib/translationLanguages.js";
import { sourceFingerprinter } from "../sourceFingerprinter.js";

const text = (name: string): FieldLike => ({ name, type: "text", localized: true });

const schemas = new Map<string, FieldLike[]>([
  ["header", [text("title")]],
  ["global:header", [text("tagline")]],
]);
const fingerprintOf = sourceFingerprinter(schemas, translationLanguages());

const COLLECTION_HEADER = { kind: "collection", collection: "header", id: "1" } as const;
const GLOBAL_HEADER = { kind: "global", global: "header" } as const;
const doc = { title: "Hello", tagline: "World" };

describe("the source fingerprint of a collection and a global that share a slug", () => {
  it("hashes the collection by the collection's own fields", () => {
    expect(Object.keys(fingerprintOf(COLLECTION_HEADER, doc) ?? {})).toEqual(["title"]);
  });

  it("hashes the global by the global's own fields", () => {
    expect(Object.keys(fingerprintOf(GLOBAL_HEADER, doc) ?? {})).toEqual(["tagline"]);
  });

  it("answers nothing for a global the plugin was not given", () => {
    expect(fingerprintOf({ kind: "global", global: "footer" }, doc)).toBeNull();
  });
});
