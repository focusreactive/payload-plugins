import { caller } from "@focus-reactive/payload-plugin-guard";
import {
  type BlocksField,
  type CollectionBeforeValidateHook,
  type CollectionSlug,
  type Field,
  isValidID,
  type PayloadRequest,
} from "payload";

import { idOf, TENANT_FIELD } from "../blockTemplates";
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

type TemplateId = number | string;

const TEMPLATE_QUERY_KEY = "pageTemplate";

const BLOCK_TYPE_KEY = "blockType";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const askedTemplateOf = (req: PayloadRequest): string | undefined => {
  const asked: unknown = req.query?.[TEMPLATE_QUERY_KEY];
  return typeof asked === "string" && asked !== "" ? asked : undefined;
};

const integerIdOf = (asked: string): number | undefined => {
  const id = Number(asked);
  return Number.isSafeInteger(id) ? id : undefined;
};

const templateIdOf = (
  req: PayloadRequest,
  templatesSlug: string,
  asked: string
): TemplateId | undefined => {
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

const pruned = (fields: readonly Field[], data: Row, referenced: readonly BlockShape[]): Row => {
  const prunedRows = (value: unknown, fieldsOfRow: (row: Row) => Field[] | undefined): unknown =>
    Array.isArray(value)
      ? value.flatMap((row: unknown) => {
          const rowFields = isRecord(row) ? fieldsOfRow(row) : undefined;
          return isRecord(row) && rowFields ? [pruned(rowFields, row, referenced)] : [];
        })
      : value;
  return fields.reduce<Row>((current, field) => {
    if (field.type === "blocks") {
      const allowed = blocksAllowedBy(field, referenced);
      return replaced(current, field.name, (value) =>
        prunedRows(value, (row) => allowed.find(({ slug }) => slug === row[BLOCK_TYPE_KEY])?.fields)
      );
    }
    if (field.type === "array") {
      return replaced(current, field.name, (value) => prunedRows(value, () => field.fields));
    }
    return containersOf(field).reduce<Row>(
      (inner, { name, fields: containerFields }) =>
        name
          ? replaced(inner, name, (value) =>
              isRecord(value) ? pruned(containerFields, value, referenced) : value
            )
          : pruned(containerFields, inner, referenced),
      current
    );
  }, data);
};

const tenantsDiffer = (template: Row, data: Row): boolean => {
  const ofTheTemplate = idOf(template[TENANT_FIELD]);
  const ofTheDocument = idOf(data[TENANT_FIELD]);
  return (
    ofTheTemplate !== undefined &&
    ofTheDocument !== undefined &&
    String(ofTheTemplate) !== String(ofTheDocument)
  );
};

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
    const id = templateIdOf(req, templatesSlug, asked);
    if (id === undefined) return ignore("the id is malformed");
    try {
      const template: unknown = await caller(req).findByIDOrNull({
        collection: templatesSlug as CollectionSlug,
        depth: 0,
        id,
      });
      if (!isRecord(template)) return ignore("it is missing or the user may not read it");
      const reason = whyNotApplicable(template, collection.slug, data);
      if (reason !== undefined) return ignore(reason);
      const { rows } = valuesForLocale(
        template.content as PageTemplateContent,
        captured,
        req.locale ?? defaultLocale,
        defaultLocale
      );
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
