import type { DocumentRef } from "./StubWorld";

export const globalRef = (slug: string): DocumentRef => ({
  collection: `stub-global:${slug}`,
  id: "document",
});
