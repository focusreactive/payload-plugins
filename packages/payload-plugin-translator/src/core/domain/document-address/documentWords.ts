import type { DocumentAddress } from "./DocumentAddress.types.js";

export function documentWords(address: DocumentAddress): string {
  return address.kind === "global"
    ? `global "${address.global}"`
    : `collection "${address.collection}"`;
}
