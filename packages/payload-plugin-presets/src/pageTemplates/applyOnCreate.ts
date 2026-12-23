import {
  type BlocksField,
  type CollectionBeforeValidateHook,
  type CollectionSlug,
  type Field,
  isValidID,
  type PayloadRequest,
} from "payload";

import { PAGE_TEMPLATE_QUERY_KEY } from "../constants";
import { BLOCK_TYPE_KEY, type DocumentId, idOf, isRecord, TENANT_FIELD } from "../documentValues";
import { containersOf } from "./capturedFields";
import { setAtPath, valueAt, valuesForLocale } from "./snapshot";
import type { CapturedField, PageTemplateContent, Row } from "./types";

interface Args {
  templatesSlug: string;
  captured: readonly CapturedField[];
  defaultLocale: string | undefined;
}

interface BlockShape {
  slug: string;
  fields: Field[];
}

type FieldsOfRow = (row: Row) => Field[] | undefined;

type Prune = (fields: readonly Field[], row: Row) => Row;

const EVERY_LOCALE = "all";

const DIGITS_ONLY = /^\d+$/u;

const askedTemplateOf = (req: PayloadRequest): string | undefined => {
  const asked: unknown = req.query?.[PAGE_TEMPLATE_QUERY_KEY];
  return typeof asked === "string" && asked !== "" ? asked : undefined;
};

const integerIdOf = (asked: string): number | undefined => {
  const id = DIGITS_ONLY.test(asked) ? Number(asked) : Number.NaN;
  return Number.isSafeInteger(id) ? id : undefined;
};

const templateIdOf = (
  req: PayloadRequest,
  templatesSlug: string,
  asked: string
): DocumentId | undefined => {
  const idType =
    req.payload.collections[templatesSlug as CollectionSlug]?.customIDType ??
    req.payload.db.defaultIDType;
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

const tenantsDiffer = (template: Row, data: Row): boolean => {
  const ofTheTemplate = idOf(template[TENANT_FIELD]);
  const ofTheDocument = idOf(data[TENANT_FIELD]);
  return ofTheTemplate !== undefined && String(ofTheTemplate) !== String(ofTheDocument);
};

const readTemplate = (req: PayloadRequest, templatesSlug: string, id: DocumentId) =>
  req.payload.findByID({
    collection: templatesSlug as CollectionSlug,
    depth: 0,
    disableErrors: true,
    id,
    overrideAccess: false,
    user: req.user ?? undefined,
  });

const whyNotApplicable = (template: Row, collectionSlug: string, data: Row): string | undefined => {
  if (template.collection !== collectionSlug)
    return `it belongs to "${String(template.collection)}"`;
  if (!isRecord(template.content)) return "it has no content";
  if (tenantsDiffer(template, data)) return "it belongs to another tenant";
  return undefined;
};

export const applyPageTemplateOnCreate =
  ({ templatesSlug, captured, defaultLocale }: Args): CollectionBeforeValidateHook =>
  async ({ collection, data, operation, req }) => {
    const asked = askedTemplateOf(req);
    if (operation !== "create" || !isRecord(data) || asked === undefined) return data;
    const ignore = (reason: string) => {
      req.payload.logger.warn(
        `[presets] page template "${asked}" is not applied to ${collection.slug}: ${reason}`
      );
      return data;
    };
    if (req.locale === EVERY_LOCALE) return ignore("it is applied to one locale at a time");
    const id = templateIdOf(req, templatesSlug, asked);
    if (id === undefined) return ignore("the id is malformed");
    try {
      const template: unknown = await readTemplate(req, templatesSlug, id);
      if (!isRecord(template)) return ignore("it is missing or the user may not read it");
      const reason = whyNotApplicable(template, collection.slug, data);
      if (reason !== undefined) return ignore(reason);
      const { rows, skipped } = valuesForLocale(
        template.content as PageTemplateContent,
        captured,
        req.locale ?? defaultLocale,
        defaultLocale
      );
      if (skipped > 0) {
        req.payload.logger.warn(
          `[presets] page template "${asked}" left out ${skipped} rows of blocks that ${collection.slug} does not allow`
        );
      }
      const fromTemplate = Object.entries(rows).reduce<Row>(
        (target, [path, value]) => setAtPath(target, path, value),
        {}
      );
      const kept = pruned(collection.fields, fromTemplate, req.payload.config.blocks ?? []);
      return Object.keys(rows).reduce<Row>(
        (target, path) => setAtPath(target, path, valueAt(kept, path.split("."))),
        data
      );
    } catch (error) {
      return ignore(error instanceof Error ? error.message : String(error));
    }
  };
