import type { Field, PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId, Payload, Where } from "../../borders.js";
import { blocksOf, isNamed, layoutFields } from "./entities.js";
import type { AccessEntity, AccessOperation, AccessTarget } from "./entities.js";
import { fitFields, holdsFields } from "./fieldWrite.js";
import type { WriteFindings } from "./fieldWrite.js";
import { localOptions } from "./personRequest.js";
import type { Requester } from "./personRequest.js";
import { runRule } from "./rules.js";

type Values = Record<string, unknown>;

export type WriteOperation = Exclude<AccessOperation, "read">;

export interface WriteOf {
  id?: DocId;
  locale?: string;
  /** The fields of the write. Before they are known only the document is checked. */
  data?: Values;
  /** An older state with every field, when the write brings it back. */
  old?: Values;
}

const siteView = { depth: 0, draft: true, fallbackLocale: false as const };

async function readTarget(
  payload: Payload,
  { global, collection = "" }: AccessTarget,
  id: DocId | undefined,
  options: object
): Promise<Values | undefined> {
  if (global) return { ...(await payload.findGlobal({ slug: global, ...options })) };
  if (id === undefined) return undefined;
  const doc: object | null = await payload.findByID({
    collection,
    id,
    disableErrors: true,
    ...options,
  });

  return doc ? { ...doc } : undefined;
}

/** The newest draft with every field, also the ones that the person cannot read. */
const storedDocument = (
  { payload, user, req }: Requester,
  target: AccessTarget,
  { id, locale }: Pick<WriteOf, "id" | "locale">
): Promise<Values | undefined> =>
  readTarget(payload, target, id, {
    ...siteView,
    ...localOptions({ user, req }),
    overrideAccess: true,
    showHiddenFields: true,
    ...(locale ? { locale } : {}),
  });

/** The newest draft as Payload shows it to the person. */
const documentView = (
  { payload, user, req }: Requester,
  target: AccessTarget,
  { id, locale }: Pick<WriteOf, "id" | "locale">
): Promise<Values | undefined> =>
  readTarget(payload, target, id, {
    ...siteView,
    ...localOptions({ user, req }),
    ...(locale ? { locale } : {}),
  });

/** Payload matches an update with the newest draft first, and then with the published document. */
async function matchesRule(
  { payload, user, req }: Requester,
  collection: string,
  { id, locale }: WriteOf,
  where: Where
): Promise<boolean> {
  const query = {
    collection,
    where: { and: [{ id: { equals: id } }, where] },
    ...localOptions({ user, req }),
    overrideAccess: true,
    ...(locale ? { locale } : {}),
  };
  const drafts = await payload.find({ ...query, draft: true, depth: 0, limit: 1 });

  return drafts.docs.length > 0 || (await payload.count(query)).totalDocs > 0;
}

/**
 * Whether the access rule of the site closes this write. Payload asks the same rule at the write
 * itself: this answer comes before the question to the person and before a model works on the
 * change, and it gives the refusal of Payload its words.
 */
export async function closedByRule(
  person: Requester,
  {
    entity,
    operation,
    req,
  }: { entity: AccessEntity; operation: WriteOperation; req: PayloadRequest },
  write: WriteOf
): Promise<boolean> {
  const { id, data } = write;
  let result: unknown;
  let readsData = false;
  const args = {
    req,
    id,
    get data() {
      readsData = true;

      return data;
    },
  };

  try {
    result = await runRule(entity, operation, args);
  } catch (err) {
    console.warn(
      `[Content Agent] The ${operation} rule of "${entity.slug}" failed:`,
      err instanceof Error ? err.message : err
    );

    return !!data;
  }

  // Before the data of the write is known, the "no" of a rule that reads it decides nothing.
  if (!result) return !!data || !readsData;
  const { collection } = entity.target;

  // Payload reads a global through the rule, so only a collection is matched here.
  if (operation === "create" || !isRecord(result) || !collection || id === undefined) return false;

  return !(await matchesRule(person, collection, write, result as Where));
}

export interface WriteFit extends WriteFindings {
  /** The data that the person may write. */
  data: Values;
  /** The written fields that have fields of their own, whole, as they were before the write. */
  full?: Values;
}

/**
 * The fields of the write that can hide a part of themselves. A field that the write does not name
 * stays out: it can hold a secret of the site, and a discard does not need it.
 */
function writtenRowFields(fields: Field[], stored: Values, sent: Values): Values {
  return Object.assign(
    {},
    ...fields.map((field) => {
      const layout = layoutFields(field);

      if (layout) return writtenRowFields(layout, stored, sent);
      const keeps = isNamed(field) && holdsFields(field) && field.name in sent;

      return keeps && field.name in stored ? { [field.name]: stored[field.name] } : {};
    })
  ) as Values;
}

/** See `fitFields`. */
export async function fitWrite(
  person: Requester,
  {
    entity,
    operation,
    req,
  }: { entity: AccessEntity; operation: WriteOperation; req: PayloadRequest },
  { id, locale, data: sent, old }: WriteOf & { data: Values }
): Promise<WriteFit> {
  const data = structuredClone(sent);
  const isUpdate = operation === "update";
  const [view, stored] = isUpdate
    ? await Promise.all([
        documentView(person, entity.target, { id, locale }),
        storedDocument(person, entity.target, { id, locale }),
      ])
    : [];

  const findings = await fitFields(entity.config.fields, {
    operation,
    req,
    id,
    data,
    view,
    stored,
    old,
    blocksBySlug: blocksOf(person.payload),
  });

  const full = stored ? writtenRowFields(entity.config.fields, stored, sent) : {};

  return { ...findings, data, ...(Object.keys(full).length ? { full } : {}) };
}
