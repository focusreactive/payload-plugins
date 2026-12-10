import type { DocumentRef } from "./StubWorld.js";

export const globalRef = (slug: string): DocumentRef => ({
  collection: `stub-global:${slug}`,
  id: "document",
});
