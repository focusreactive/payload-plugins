import type { CollectionSlug, Payload, PayloadRequest } from "payload";

import {
  collectionAddressOf,
  storedKeyOf,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";
import type { AuthorisedWork } from "../../shared/access/authorised.js";
import { ServerResponse } from "../../shared/index.js";
import { getAllCollectionIds } from "../../shared/payload/collections.js";
import type { DocumentsAsked } from "../../shared/payload/localesHoldingContent.js";
import type { RunRecordStore } from "../../modules/runs/index.js";
import { isCollectionAvailable, refusalOfUnavailable } from "../_lib/index.js";

import type { EnqueueConfig } from "./model.js";
import type { Subject } from "./Subject.types.js";

export const idOf = (document: DocumentAddress): string => {
  return collectionAddressOf(document).id;
};

export const documentsIn = (work: readonly AuthorisedWork[]): string[] => {
  return [...new Set(work.map((item) => idOf(item.document)))];
};

export const logSlugOf = (subject: Subject): string => {
  return subject.kind === "global" ? subject.address.global : subject.slug;
};

export const documentsAsked = (
  subject: Subject,
  authorised: readonly AuthorisedWork[]
): DocumentsAsked => {
  if (subject.kind === "global") return subject.address;
  return {
    kind: "collection",
    collection: subject.slug as CollectionSlug,
    grantedIds: documentsIn(authorised),
  };
};

export const refusalOf = (
  subject: Subject,
  config: EnqueueConfig,
  payload: Payload
): Response | null => {
  if (subject.kind === "global")
    return refusalOfUnavailable(subject.address, config.managed, payload);
  if (isCollectionAvailable(subject.slug, config.managed.collections)) return null;
  return ServerResponse.badRequest("Content of this collection is not available for translation");
};

export const documentsNamedBy = async (
  req: PayloadRequest,
  subject: Subject,
  allowed: number
): Promise<{ documents: DocumentAddress[]; total: number }> => {
  if (subject.kind === "global") return { documents: [subject.address], total: 1 };

  const { slug, which } = subject;
  const { ids, total } =
    which.kind === "every"
      ? await getAllCollectionIds(req.payload, slug as CollectionSlug, req.user, allowed + 1)
      : { ids: which.ids, total: which.ids.length };
  return {
    documents: ids.map((id) => ({ kind: "collection" as const, collection: slug, id })),
    total,
  };
};

export const liveRunsOf = async (
  runs: RunRecordStore,
  subject: Subject,
  authorised: readonly AuthorisedWork[]
) => {
  if (subject.kind === "global") return await runs.findLiveByDocument(storedKeyOf(subject.address));
  const slug = subject.slug as CollectionSlug;
  return subject.which.kind === "every"
    ? await runs.findLiveInCollection(slug)
    : await runs.findLiveForDocuments(slug, documentsIn(authorised));
};
