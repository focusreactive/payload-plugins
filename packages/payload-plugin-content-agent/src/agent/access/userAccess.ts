import type { Payload, PayloadUser } from "../../borders.js";
import type { SchemaContext } from "../../types.js";
import { accessEntities, blocksOf } from "./entities.js";
import type { AccessEntity, AccessOperation, AccessTarget } from "./entities.js";
import { requestFor } from "./personRequest.js";
import type { Requester } from "./personRequest.js";
import { markClosedFields } from "./personSchema.js";
import { closedFieldRules, rulingsOf } from "./rules.js";
import type { Ruling } from "./rules.js";
import { keyOf, limitsNote, refusalTexts, targetsOf } from "./texts.js";
import { writeAccess } from "./writeAccess.js";
import type { WriteOf, WriteOperation } from "./writeRules.js";

export interface FittedWrite {
  /** The data to write. */
  data: Record<string, unknown>;
  /** The changes that are not in it, because the rules of the site do not allow them. */
  leftOut: string[];
}

/**
 * What the person of a request may do in the CMS, by the access rules of the site. Payload checks
 * the rules itself at each read and write: this is what the agent has to know before it.
 */
export interface UserAccess {
  payload: Payload;
  user: PayloadUser;
  entities: AccessEntity[];
  /** The schema without the collections and globals the person cannot read. */
  schema: SchemaContext;
  /** The same schema for the tools that change a stored document. */
  updateSchema: SchemaContext;
  /** The same schema for the tools that only read: see `SchemaPurpose`. */
  readSchema: SchemaContext;
  /** The person cannot read a collection or global of the schema, or reads a part of it. */
  readsPart: boolean;
  /** False when the rules of the site close the operation for the whole target. */
  allows: (operation: AccessOperation, target: AccessTarget) => boolean;
  /** The refusal of an operation, with the targets that are open to the person. */
  refusal: (operation: AccessOperation, target: AccessTarget) => string;
  /**
   * The refusal of one write, or null when the person may make it. Without `data` it is an early
   * check of the document. With `data` it gives the words for a write that Payload refused.
   */
  writeRefusal: (
    operation: WriteOperation,
    target: AccessTarget,
    write: WriteOf
  ) => Promise<string | null>;
  /**
   * The write as the person may make it, or its refusal. A value that they cannot see keeps its
   * stored value. A change that the rules do not allow is refused when the model asked for it, and
   * left out when a tool added it.
   */
  fitWrite: (
    operation: WriteOperation,
    target: AccessTarget,
    write: WriteOf & { data: Record<string, unknown> }
  ) => Promise<FittedWrite | { refused: string }>;
  /** What the model is told about the limits. Empty for a person without limits. */
  note: string;
  /** Notes the document as it was saved, when the rules took a change out of the write. */
  noteSaved: (target: AccessTarget, write: WriteOf, saved: Record<string, unknown>) => void;
}

const CLOSED: Ruling = { verdict: "none", forNobody: false };

export async function loadUserAccess(
  person: Requester & { schema: SchemaContext }
): Promise<UserAccess> {
  const { payload, user, schema: siteSchema } = person;
  const entities = accessEntities(payload);
  const byKey = new Map(entities.map((entity) => [keyOf(entity.target), entity]));
  const entityOf = (target: AccessTarget) => byKey.get(keyOf(target));
  const context = { person, req: await requestFor(person) };
  const rulings = new Map(
    await Promise.all(
      entities.map(
        async (entity) => [keyOf(entity.target), await rulingsOf(entity, context)] as const
      )
    )
  );

  // A target the config does not have has no rules to check: it stays closed.
  const rulingOf = (operation: AccessOperation, target: AccessTarget): Ruling =>
    rulings.get(keyOf(target))?.[operation] ?? CLOSED;
  const allows = (operation: AccessOperation, target: AccessTarget): boolean =>
    rulingOf(operation, target).verdict !== "none";

  const readable: SchemaContext = {
    ...siteSchema,
    collections: siteSchema.collections.filter(({ slug }) => allows("read", { collection: slug })),
    globals: siteSchema.globals.filter(({ slug }) => allows("read", { global: slug })),
  };
  const marks = { blocksBySlug: blocksOf(payload), closes: closedFieldRules(context) };
  const [schema, updateSchema, readSchema] = await Promise.all(
    (["all", "updates", "reads"] as const).map((purpose) =>
      markClosedFields(readable, entityOf, { ...marks, purpose })
    )
  );
  const siteTargets = targetsOf(siteSchema);
  const refusals = refusalTexts(schema, rulingOf);

  return {
    payload,
    user,
    entities,
    schema,
    updateSchema,
    readSchema,
    readsPart: siteTargets.some((target) => {
      const { verdict, forNobody } = rulingOf("read", target);

      return verdict !== "all" && !forNobody;
    }),
    allows,
    refusal: refusals.target,
    ...writeAccess({
      person,
      entityOf,
      allows,
      refusals,
      defaultLocale: siteSchema.defaultLocale,
    }),
    note: limitsNote(schema, rulingOf, targetsOf(schema).length < siteTargets.length),
  };
}
