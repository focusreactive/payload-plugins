import type { DocumentAddress } from "./DocumentAddress.types.js";

export function slugOf(address: DocumentAddress): string {
  return address.kind === "global" ? address.global : address.collection;
}
