import type { PayloadRequest } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/http/ServerResponse.js";
import { NOT_FOUND } from "../../shared/http/readRefusals.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { registeredConfigOf } from "../../shared/payload/registeredConfigOf.js";

import type { ReadableDocument } from "./ReadableDocument.types.js";

type Readable<Address extends DocumentAddress> =
  | { readable: true; document: ReadableDocument<Address> }
  | { readable: false; refusal: Response };

export async function requireReadableDocument<Address extends DocumentAddress>(question: {
  req: PayloadRequest;
  document: Address;
  sourceLocale: string;
}): Promise<Readable<Address>> {
  const { req, document: address, sourceLocale } = question;
  if (address.kind === "global" && !registeredConfigOf(req.payload, address)) {
    return { readable: false, refusal: ServerResponse.notFound(NOT_FOUND) };
  }
  const content = await fetchDocumentLocale({
    payload: req.payload,
    document: address,
    locale: sourceLocale,
    user: req.user,
  });

  if (!content) return { readable: false, refusal: ServerResponse.notFound(NOT_FOUND) };
  return {
    readable: true,
    document: { address, content: content as Record<string, unknown> } as ReadableDocument<Address>,
  };
}
