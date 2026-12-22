import type { PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId, Payload, Where } from "../../borders.js";
import { blocksOf } from "./entities.js";
import type { AccessEntity, AccessOperation, AccessTarget } from "./entities.js";
import { deniedFields } from "./fieldRules.js";
import { runRule } from "./rules.js";
import type { Refusals } from "./texts.js";

export type WriteOperation = Exclude<AccessOperation, "read">;

export interface WriteCheck {
  id?: DocId;
  /** The fields of the write. The check may put hidden stored values back into its rows. */
  data?: Record<string, unknown>;
  locale?: string;
}

async function matchesRule(
  payload: Payload,
  collection: string,
  id: DocId,
  where: Where
): Promise<boolean> {
  const { totalDocs } = await payload.count({
    collection,
    where: { and: [{ id: { equals: id } }, where] },
    overrideAccess: true,
  });

  return totalDocs > 0;
}

/** The draft of the document with every field, also the ones the person cannot read. */
async function storedDocument(
  payload: Payload,
  target: AccessTarget,
  { id, locale }: WriteCheck
): Promise<Record<string, unknown> | undefined> {
  const options = {
    depth: 0,
    draft: true,
    overrideAccess: true,
    showHiddenFields: true,
    fallbackLocale: false as const,
    ...(locale ? { locale } : {}),
  };

  if (target.global) return { ...(await payload.findGlobal({ slug: target.global, ...options })) };
  if (id === undefined) return undefined;
  const collection = target.collection ?? "";
  const doc: object | null = await payload.findByID({
    collection,
    id,
    disableErrors: true,
    ...options,
  });

  return doc ? { ...doc } : undefined;
}

export interface WriteRequest {
  payload: Payload;
  req: PayloadRequest;
  entity: AccessEntity;
  operation: WriteOperation;
  write: WriteCheck;
  refusals: Refusals;
}

async function documentRefusal(request: WriteRequest): Promise<string | null> {
  const { payload, req, entity, operation, write, refusals } = request;
  const { target } = entity;
  const { id, data } = write;
  let result: unknown;

  try {
    result = await runRule(entity, operation, { req, id, data });
  } catch {
    result = false;
  }

  if (operation === "create") return result ? null : refusals.target(operation, target);
  // A rule may read the data of the write: before the data is known its "no" decides nothing.
  if (!result) return data ? refusals.document(target, id) : null;
  // Payload itself reads a global through the rule, so only a collection is matched here.
  if (!isRecord(result) || !target.collection) return null;
  const matches =
    id !== undefined && (await matchesRule(payload, target.collection, id, result as Where));

  return matches ? null : refusals.document(target, id);
}

/** The refusal of one write, or null when the rules of the site allow it to the person. */
export async function checkWrite(request: WriteRequest): Promise<string | null> {
  const refused = await documentRefusal(request);

  if (refused) return refused;
  const { payload, req, entity, operation, write, refusals } = request;
  const { id, data } = write;
  const hasRules =
    operation === "create" ? entity.createRules : entity.updateRules || entity.readRules;

  if (!data || !hasRules) return null;
  const denied = await deniedFields(entity.config.fields, {
    operation,
    req,
    id,
    data,
    stored:
      operation === "update" ? await storedDocument(payload, entity.target, write) : undefined,
    blocksBySlug: blocksOf(payload),
  });

  return denied.length ? refusals.fields(entity.target, denied) : null;
}
