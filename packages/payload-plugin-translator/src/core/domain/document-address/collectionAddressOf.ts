import { TranslatorBug } from "../../errors/index.js";

import type { CollectionAddress, DocumentAddress } from "./DocumentAddress.types.js";

export function collectionAddressOf(address: DocumentAddress): CollectionAddress {
  if (address.kind === "global") {
    throw new TranslatorBug(
      `the global "${address.global}" reached code that serves collection documents only`
    );
  }
  return address;
}
