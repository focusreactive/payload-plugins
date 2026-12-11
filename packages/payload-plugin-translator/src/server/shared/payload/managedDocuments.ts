import type { ManagedSlice } from "./ManagedDocument.shapes.js";
import type { ManagedDocument, ManagedDocuments, ManagedSource } from "./ManagedDocuments.types.js";

const slugsOf = (named: readonly { readonly slug: string }[] | undefined): Set<string> => {
  return new Set((named ?? []).map(({ slug }) => slug));
};

export function managedSetOf(names: ManagedSource): ManagedDocuments {
  return { collections: slugsOf(names.collections), globals: slugsOf(names.globals) };
}

export function managedDocumentsOf<Collection extends ManagedSlice, Global extends ManagedSlice>(
  source: ManagedSource<Collection, Global>,
  managed: ManagedDocuments
): ManagedDocument<Collection, Global>[] {
  const collections = (source.collections ?? [])
    .filter(({ slug }) => managed.collections.has(slug))
    .map((config): ManagedDocument<Collection, Global> => {
      return { kind: "collection", slug: config.slug, config };
    });
  const globals = (source.globals ?? [])
    .filter(({ slug }) => managed.globals.has(slug))
    .map((config): ManagedDocument<Collection, Global> => {
      return { kind: "global", slug: config.slug, config };
    });
  return [...collections, ...globals];
}
