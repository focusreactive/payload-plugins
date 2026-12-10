import type { ManagedSlice } from "./ManagedDocument.shapes.js";
import type { ManagedDocuments, ManagedSource } from "./ManagedDocuments.types.js";
import { managedDocumentsOf } from "./managedDocuments.js";

export function managedCollectionsOf<Collection extends ManagedSlice>(
  source: ManagedSource<Collection>,
  managed: ManagedDocuments
): Collection[] {
  return managedDocumentsOf(source, managed).flatMap((entry) => {
    return entry.kind === "collection" ? [entry.config] : [];
  });
}
