import type { CollectionSlug, GlobalSlug, Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { AUTO_TRANSLATE_SKIP_CONTEXT_KEY } from "../../../types/AutoTranslateContext.js";

import type { ApprovedWrite } from "./ApprovedWrite.js";
import type { RequestScope } from "./RequestScope.shapes.js";
import { freshReq } from "./RequestScope.shapes.js";
import type { WriteDestination } from "./WriteDestination.types.js";

type Requester = Record<string, unknown>;

/**
 * Payload strips a field the requester may not write rather than throwing
 * (`fields/hooks/beforeValidate/promise.js`); the document's own `update` rule does throw, which
 * is why the write is approved before it is sent. With nobody to name, the write is unchecked.
 */
function enforcedAtTheWrite(
  requester: Requester | null
): { overrideAccess: false; user: Requester } | Record<string, never> {
  if (!requester) return {};
  return { overrideAccess: false, user: requester };
}

type Write = {
  payload: Payload;
  document: DocumentAddress;
  scope: RequestScope;
  requester: Requester | null;
  data: ApprovedWrite;
  where: WriteDestination;
};

export function sendToPayload(write: Write) {
  const { payload, document, scope, requester, data, where } = write;
  const sent = {
    req: freshReq(scope),
    ...enforcedAtTheWrite(requester),
    context: { [AUTO_TRANSLATE_SKIP_CONTEXT_KEY]: true },
    data,
    ...where,
  };

  switch (document.kind) {
    case "collection":
      // security-allow local-api: enforcedAtTheWrite carries the requester, and the write was approved against the host's update rule with exactly this payload
      return payload.update({
        ...sent,
        collection: document.collection as CollectionSlug,
        id: document.id,
      });
    case "global":
      // security-allow local-api: enforcedAtTheWrite carries the requester, and the write was approved against the host's update rule with exactly this payload
      return payload.updateGlobal({ ...sent, slug: document.global as GlobalSlug });
    default:
      return document satisfies never;
  }
}
