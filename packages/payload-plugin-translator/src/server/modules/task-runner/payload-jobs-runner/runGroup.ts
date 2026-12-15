import type { DocumentAddress } from "../../../../core/domain/document-address/index.js";
import { askOf, type AuthorisedWork } from "../../../shared/access/authorised.js";

type RunGroup = {
  document: DocumentAddress;
  sourceLng: string;
  publishOnTranslation: boolean;
  requesterId: string | number | null;
  requesterCollection: string | null;
};

function runGroupOf(work: AuthorisedWork): RunGroup {
  const { publishOnTranslation, requester } = askOf(work);
  return {
    document: work.document,
    sourceLng: work.sourceLng,
    publishOnTranslation,
    requesterId: requester?.userId ?? null,
    requesterCollection: requester?.userCollection ?? null,
  };
}

export function runGroupKey(work: AuthorisedWork): string {
  return JSON.stringify(runGroupOf(work));
}
