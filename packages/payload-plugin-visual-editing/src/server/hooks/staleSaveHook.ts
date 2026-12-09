import type { CollectionBeforeChangeHook, GlobalBeforeChangeHook, PayloadRequest } from "payload";

import { APIError } from "payload";

import type { VeDocument } from "../../shared/protocol.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { isWrittenOnThePage, timeOf } from "../pageWrites.js";

export const STALE_SAVE_STATUS = 409;

export const STALE_SAVE_NAME = "StaleSaveError";

export const STALE_SAVE_MESSAGE =
  "This document was changed on the page in another window. Reload the page to see those changes: what you changed here was not saved.";

const formBaseOf = (req: PayloadRequest): number | null =>
  req.payloadAPI === "REST" && isPlainObject(req.data) ? timeOf(req.data.updatedAt) : null;

const refuseAStaleSave = async (
  req: PayloadRequest,
  document: VeDocument,
  originalDoc: unknown
): Promise<void> => {
  const savedFrom = formBaseOf(req);
  const stored = isPlainObject(originalDoc) ? timeOf(originalDoc.updatedAt) : null;
  if (savedFrom === null || stored === null || savedFrom >= stored) return;
  if (!(await isWrittenOnThePage(req.payload, document, stored))) return;
  const refusal = new APIError(STALE_SAVE_MESSAGE, STALE_SAVE_STATUS, { stale: true }, true);
  refusal.name = STALE_SAVE_NAME;
  throw refusal;
};

export const createCollectionStaleSaveHook =
  (): CollectionBeforeChangeHook =>
  async ({ collection, data, operation, originalDoc, req }) => {
    if (operation !== "update" || !isPlainObject(originalDoc)) return data;
    const document: VeDocument = {
      collectionSlug: collection.slug,
      docId: String(originalDoc.id),
      kind: "collection",
    };
    await refuseAStaleSave(req, document, originalDoc);
    return data;
  };

export const createGlobalStaleSaveHook =
  (): GlobalBeforeChangeHook =>
  async ({ data, global, originalDoc, req }) => {
    await refuseAStaleSave(req, { collectionSlug: global.slug, kind: "global" }, originalDoc);
    return data;
  };
