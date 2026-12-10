import type { DocumentAddress } from "./DocumentAddress.types.js";

export function logFieldsOf(address: DocumentAddress): Record<string, string> {
  if (address.kind === "global") return { global: address.global };
  return { collection: address.collection, documentId: address.id };
}
