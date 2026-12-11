import type { DocumentAddress } from "../../../core/domain/document-address/index.js";

import type { readByTheCaller } from "./readByTheCaller.js";

/**
 * Minted only by `requireReadableDocument`, after Payload's read rules let the caller see it.
 */
export type ReadableDocument<Address extends DocumentAddress = DocumentAddress> = {
  readonly address: Address;
  readonly content: Record<string, unknown>;
  readonly [readByTheCaller]: true;
};
