import type { Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/http/ServerResponse.js";
import { NOT_FOUND, NOT_MANAGED } from "../../shared/http/readRefusals.js";
import { registeredConfigOf } from "../../shared/payload/registeredConfigOf.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

import { isDocumentAvailable } from "./isDocumentAvailable.js";

/**
 * An unlisted global answers 404, so a guessed slug does not reveal which globals the project
 * translates.
 */
export function refusalOfUnavailable(
  address: DocumentAddress,
  managed: ManagedDocuments,
  payload: Payload,
  collectionMessage: string = NOT_MANAGED
): Response | null {
  if (address.kind === "global") {
    const served = isDocumentAvailable(address, managed) && registeredConfigOf(payload, address);
    return served ? null : ServerResponse.notFound(NOT_FOUND);
  }
  if (isDocumentAvailable(address, managed)) return null;
  return ServerResponse.badRequest(collectionMessage);
}
