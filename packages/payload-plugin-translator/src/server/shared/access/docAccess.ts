import {
  docAccessOperation,
  docAccessOperationGlobal,
  type CollectionSlug,
  type Payload,
  type PayloadRequest,
} from "payload";

import { slugOf, type DocumentAddress } from "../../../core/domain/document-address/index.js";
import { registeredConfigOf } from "../payload/registeredConfigOf.js";
import type { DocPermissions } from "./DocPermissions.types.js";
import { PermissionCheckFailed } from "./PermissionCheckFailed.js";

type EvaluateCollectionAccess = (args: {
  id: string;
  collection: unknown;
  data: Record<string, unknown>;
  req: PayloadRequest;
}) => Promise<DocPermissions>;

type EvaluateGlobalAccess = (args: {
  globalConfig: unknown;
  data: Record<string, unknown>;
  req: PayloadRequest;
}) => Promise<DocPermissions>;

/**
 * Payload's evaluators are generic over the host's own slugs and want its sanitized config, neither
 * of which a plugin registered at config time can name.
 */
const evaluateCollection = docAccessOperation as unknown as EvaluateCollectionAccess;
const evaluateGlobal = docAccessOperationGlobal as unknown as EvaluateGlobalAccess;

type AccessQuery = {
  payload: Payload;
  document: DocumentAddress;
  data: Record<string, unknown>;
  req: PayloadRequest;
};

function noConfigFor(document: DocumentAddress): PermissionCheckFailed {
  return new PermissionCheckFailed(
    `no ${document.kind} "${slugOf(document)}" is registered to evaluate`
  );
}

function evaluation(query: AccessQuery): Promise<DocPermissions> {
  const { payload, document, data, req } = query;

  switch (document.kind) {
    case "collection": {
      const collection = payload.collections[document.collection as CollectionSlug];
      if (!collection) throw noConfigFor(document);
      return evaluateCollection({ id: document.id, collection, data, req });
    }
    case "global": {
      const globalConfig = registeredConfigOf(payload, document);
      if (!globalConfig) throw noConfigFor(document);
      return evaluateGlobal({ globalConfig, data, req });
    }
    default:
      return document satisfies never;
  }
}

/**
 * What the document's access rules grant this request.
 *
 * @throws {PermissionCheckFailed} when a rule throws or the document has no registered config: the
 * caller's save may already be rolled back, so it is not a refusal.
 */
export async function evaluateAccess(query: AccessQuery): Promise<DocPermissions> {
  try {
    return await evaluation(query);
  } catch (error) {
    if (error instanceof PermissionCheckFailed) throw error;
    throw new PermissionCheckFailed(
      error instanceof Error ? error.message : "the access rules could not be evaluated",
      { cause: error }
    );
  }
}
