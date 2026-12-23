import {
  type BlocksField,
  type CollectionSlug,
  type Field,
  isValidID,
  type Payload,
  type PayloadRequest,
} from "payload";

import { BLOCK_TYPE_KEY, type DocumentId, idOf, isRecord, TENANT_FIELD } from "../documentValues";
import { containersOf } from "./capturedFields";
import { setAtPath, valueAt, valuesForLocale } from "./snapshot";
import type { CapturedField, PageTemplateContent, Row } from "./types";

export interface TemplateRowsQuery {
  payload: Payload;
  user: PayloadRequest["user"];
  templatesSlug: string;
  asked: string;
  collection: { slug: string; fields: Field[] };
  captured: readonly CapturedField[];
  locale: string | undefined;
  defaultLocale: string | undefined;
}

export type TemplateProblem = "loadFailed" | "wrongCollection";

export type TemplateRows =
  | {
      found: true;
      name: string;
      rows: Record<string, Row[]>;
      skipped: number;
      tenant: DocumentId | undefined;
    }
  | { found: false; problem: TemplateProblem; reason: string };

interface BlockShape {
  slug: string;
  fields: Field[];
}

type FieldsOfRow = (row: Row) => Field[] | undefined;

type Prune = (fields: readonly Field[], row: Row) => Row;

const DIGITS_ONLY = /^\d+$/u;

const integerIdOf = (asked: string): number | undefined => {
  const id = DIGITS_ONLY.test(asked) ? Number(asked) : Number.NaN;
  return Number.isSafeInteger(id) ? id : undefined;
};

const templateIdOf = (
  payload: Payload,
  templatesSlug: string,
  asked: string
): DocumentId | undefined => {
  const idType =
    payload.collections[templatesSlug as CollectionSlug]?.customIDType ?? payload.db.defaultIDType;
  const id = idType === "number" ? integerIdOf(asked) : asked;
  return id !== undefined && isValidID(id, idType) ? id : undefined;
};

const blocksAllowedBy = (field: BlocksField, referenced: readonly BlockShape[]): BlockShape[] =>
  field.blockReferences
    ? field.blockReferences.flatMap((reference) => {
        if (typeof reference !== "string") return [reference];
        const block = referenced.find(({ slug }) => slug === reference);
        return block ? [block] : [];
      })
    : field.blocks;

const replaced = (data: Row, name: string, prune: (value: unknown) => unknown): Row =>
  Object.hasOwn(data, name) ? { ...data, [name]: prune(data[name]) } : data;

const prunedRows = (value: unknown, fieldsOfRow: FieldsOfRow, prune: Prune): unknown =>
  Array.isArray(value)
    ? value.flatMap((row: unknown) => {
        const rowFields = isRecord(row) ? fieldsOfRow(row) : undefined;
        return isRecord(row) && rowFields ? [prune(rowFields, row)] : [];
      })
    : value;

const pruned = (fields: readonly Field[], data: Row, referenced: readonly BlockShape[]): Row => {
  const prune: Prune = (rowFields, row) => pruned(rowFields, row, referenced);
  return fields.reduce<Row>((current, field) => {
    if (field.type === "blocks") {
      const allowed = blocksAllowedBy(field, referenced);
      const fieldsOfBlock: FieldsOfRow = (row) =>
        allowed.find(({ slug }) => slug === row[BLOCK_TYPE_KEY])?.fields;
      return replaced(current, field.name, (value) => prunedRows(value, fieldsOfBlock, prune));
    }
    if (field.type === "array") {
      return replaced(current, field.name, (value) => prunedRows(value, () => field.fields, prune));
    }
    return containersOf(field).reduce<Row>(
      (inner, { name, fields: containerFields }) =>
        name
          ? replaced(inner, name, (value) =>
              isRecord(value) ? prune(containerFields, value) : value
            )
          : prune(containerFields, inner),
      current
    );
  }, data);
};

export const belongsToAnotherTenant = (tenant: DocumentId | undefined, data: Row): boolean => {
  const ofTheDocument = idOf(data[TENANT_FIELD]);
  return tenant !== undefined && String(tenant) !== String(ofTheDocument);
};

const readTemplate = (
  { payload, user, templatesSlug, locale }: TemplateRowsQuery,
  id: DocumentId
) =>
  payload.findByID({
    collection: templatesSlug as CollectionSlug,
    depth: 0,
    disableErrors: true,
    id,
    locale,
    overrideAccess: false,
    user: user ?? undefined,
  });

export const ANOTHER_TENANT = "it belongs to another tenant";

const unavailable = (reason: string): TemplateRows => ({
  found: false,
  problem: "loadFailed",
  reason,
});

const whyNotApplicable = (template: Row, collectionSlug: string): TemplateRows | undefined => {
  if (template.collection !== collectionSlug) {
    return {
      found: false,
      problem: "wrongCollection",
      reason: `it belongs to "${String(template.collection)}"`,
    };
  }
  return isRecord(template.content) ? undefined : unavailable("it has no content");
};

const rowsOfTemplate = (query: TemplateRowsQuery, template: Row): TemplateRows => {
  const { rows, skipped } = valuesForLocale(
    template.content as PageTemplateContent,
    query.captured,
    query.locale ?? query.defaultLocale,
    query.defaultLocale
  );
  const fromTemplate = Object.entries(rows).reduce<Row>(
    (target, [path, value]) => setAtPath(target, path, value),
    {}
  );
  const kept = pruned(query.collection.fields, fromTemplate, query.payload.config.blocks ?? []);
  const keptRows = Object.fromEntries(
    Object.keys(rows).map((path) => {
      const value = valueAt(kept, path.split("."));
      return [path, Array.isArray(value) ? (value as Row[]) : []];
    })
  );
  const name = typeof template.name === "string" ? template.name : "";
  return { found: true, name, rows: keptRows, skipped, tenant: idOf(template[TENANT_FIELD]) };
};

export const templateRowsFor = async (query: TemplateRowsQuery): Promise<TemplateRows> => {
  const id = templateIdOf(query.payload, query.templatesSlug, query.asked);
  if (id === undefined) return unavailable("the id is malformed");
  try {
    const template: unknown = await readTemplate(query, id);
    if (!isRecord(template)) return unavailable("it is missing or the user may not read it");
    return whyNotApplicable(template, query.collection.slug) ?? rowsOfTemplate(query, template);
  } catch (error) {
    return unavailable(error instanceof Error ? error.message : String(error));
  }
};

export const applicableTo = (outcome: TemplateRows, data: Row): TemplateRows =>
  outcome.found && belongsToAnotherTenant(outcome.tenant, data)
    ? unavailable(ANOTHER_TENANT)
    : outcome;
