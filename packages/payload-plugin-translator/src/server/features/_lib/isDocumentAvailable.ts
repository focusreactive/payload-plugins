import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

export function isDocumentAvailable(address: DocumentAddress, managed: ManagedDocuments): boolean {
  switch (address.kind) {
    case "collection":
      return managed.collections.has(address.collection);
    case "global":
      return managed.globals.has(address.global);
    default:
      return address satisfies never;
  }
}
