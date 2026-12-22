import { createLocalReq } from "payload";
import type { DocId, Payload, PayloadUser } from "../../borders.js";
import type { SchemaContext } from "../../types.js";
import { accessEntities } from "./entities.js";
import type { AccessEntity, AccessOperation, AccessTarget } from "./entities.js";
import { runRule, verdictsOf } from "./rules.js";
import type { Verdict } from "./rules.js";
import { keyOf, limitsNote, refusalTexts, targetsOf } from "./texts.js";
import { checkWrite } from "./writeCheck.js";
import type { WriteCheck, WriteOperation } from "./writeCheck.js";

/**
 * What the person of a request may do in the CMS, by the access rules of the site. The rules of
 * the collections and globals run once per request; a write is checked against its document.
 */
export interface UserAccess {
  payload: Payload;
  user: PayloadUser;
  entities: AccessEntity[];
  /** The schema without the collections and globals the person cannot read. */
  schema: SchemaContext;
  /** The person cannot read a collection or global of the schema, or reads a part of it. */
  readsPart: boolean;
  /** False when the role of the person excludes the operation for the whole target. */
  allows: (operation: AccessOperation, target: AccessTarget) => boolean;
  /** The access rule limits the operation to some documents, or needs the document to decide. */
  allowsSome: (operation: AccessOperation, target: AccessTarget) => boolean;
  /** The refusal of an operation, with the targets that are open to the person. */
  refusal: (operation: AccessOperation, target: AccessTarget) => string;
  /**
   * The refusal of one write, or null when the person may make it. Without `data` it is an early
   * check of the document: the write itself is checked again with its data.
   */
  writeRefusal: (
    operation: WriteOperation,
    target: AccessTarget,
    write: WriteCheck
  ) => Promise<string | null>;
  /** The person reads every field of every document of the target (or of the document `id`). */
  readsAll: (entity: AccessEntity, id?: DocId) => Promise<boolean>;
  /** The person may update every document of the target with this data. */
  updatesAll: (entity: AccessEntity, data: Record<string, unknown>) => Promise<boolean>;
  /** What the model is told about the limits. Empty for a person without limits. */
  note: string;
}

export async function loadUserAccess({
  payload,
  user,
  schema: siteSchema,
}: {
  payload: Payload;
  user: PayloadUser;
  schema: SchemaContext;
}): Promise<UserAccess> {
  const entities = accessEntities(payload);
  const byKey = new Map(entities.map((entity) => [keyOf(entity.target), entity]));
  const requestFor = (locale?: string) =>
    createLocalReq({ user, ...(locale ? { locale } : {}) }, payload);
  const req = entities.length ? await requestFor() : null;
  const verdicts = new Map(
    req
      ? await Promise.all(
          entities.map(
            async (entity) => [keyOf(entity.target), await verdictsOf(entity, req)] as const
          )
        )
      : []
  );

  // A target the config does not have has no rules to check: it stays closed.
  const verdict = (operation: AccessOperation, target: AccessTarget): Verdict =>
    verdicts.get(keyOf(target))?.[operation] ?? "none";
  const allows = (operation: AccessOperation, target: AccessTarget): boolean =>
    verdict(operation, target) !== "none";

  const schema: SchemaContext = {
    ...siteSchema,
    collections: siteSchema.collections.filter(({ slug }) => allows("read", { collection: slug })),
    globals: siteSchema.globals.filter(({ slug }) => allows("read", { global: slug })),
  };
  const siteTargets = targetsOf(siteSchema);
  const refusals = refusalTexts(schema, allows);

  return {
    payload,
    user,
    entities,
    schema,
    readsPart: siteTargets.some((target) => verdict("read", target) !== "all"),
    allows,
    allowsSome: (operation, target) => verdict(operation, target) === "some",
    refusal: refusals.target,
    writeRefusal: async (operation, target, write) => {
      const entity = byKey.get(keyOf(target));

      if (!entity || !allows(operation, target)) return refusals.target(operation, target);
      const ownReq = await requestFor(write.locale);

      return checkWrite({ payload, req: ownReq, entity, operation, write, refusals });
    },
    readsAll: async (entity, id) => {
      if (entity.readRules || verdict("read", entity.target) !== "all" || !req) return false;
      if (entity.joined.some((slug) => verdict("read", { collection: slug }) !== "all"))
        return false;

      return id === undefined || (await runRule(entity, "read", { req, id })) === true;
    },
    updatesAll: async (entity, data) =>
      !entity.updateRules &&
      verdict("update", entity.target) === "all" &&
      !!req &&
      (await runRule(entity, "update", { req, data })) === true,
    note: limitsNote(schema, verdict, targetsOf(schema).length < siteTargets.length),
  };
}
