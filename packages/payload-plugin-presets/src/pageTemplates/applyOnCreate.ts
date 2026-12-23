import {
  type CollectionBeforeOperationHook,
  getDefaultValue,
  type Operation,
  type PayloadRequest,
  type SanitizedCollectionConfig,
} from "payload";

import { EVERY_LOCALE, PAGE_TEMPLATE_QUERY_KEY } from "../constants";
import { type DocumentId, idOf, isRecord, TENANT_FIELD } from "../documentValues";
import { setAtPath } from "./snapshot";
import { ANOTHER_TENANT, belongsToAnotherTenant, templateRowsFor } from "./templateRows";
import type { PageTemplateOnCreateProps, Row } from "./types";

const TEMPLATE_TAKEN = "presetsPageTemplateTaken";

export const askedTemplateOf = (req: Pick<PayloadRequest, "query">): string | undefined => {
  const asked: unknown = req.query?.[PAGE_TEMPLATE_QUERY_KEY];
  return typeof asked === "string" && asked !== "" ? asked : undefined;
};

export const askedTemplateOfCreateForm = ({
  operation,
  req,
}: {
  operation: Operation;
  req: Pick<PayloadRequest, "locale" | "query">;
}): string | undefined =>
  operation === "create" && req.locale !== EVERY_LOCALE ? askedTemplateOf(req) : undefined;

const warnerOf =
  (req: PayloadRequest, asked: string, collectionSlug: string) => (message: string) =>
    req.payload.logger.warn(
      `[presets] page template "${asked}" is not applied to ${collectionSlug}: ${message}`
    );

const takenTemplateOf = (req: PayloadRequest): string | undefined => {
  if (req.context[TEMPLATE_TAKEN] === true) return undefined;
  const asked = askedTemplateOf(req);
  if (asked !== undefined) req.context[TEMPLATE_TAKEN] = true;
  return asked;
};

const tenantOfTheDocument = async (
  collection: SanitizedCollectionConfig,
  data: Row,
  req: PayloadRequest
): Promise<DocumentId | undefined> => {
  const given = data[TENANT_FIELD];
  const tenantField = collection.fields.find(
    (field) => "name" in field && field.name === TENANT_FIELD
  );
  const defaultValue =
    tenantField && "defaultValue" in tenantField ? tenantField.defaultValue : undefined;
  if (given !== undefined || defaultValue === undefined) return idOf(given);
  return idOf(
    await getDefaultValue({ defaultValue, locale: req.locale ?? undefined, req, user: req.user })
  );
};

export const applyPageTemplateOnCreate =
  ({
    templatesSlug,
    captured,
    defaultLocale,
  }: PageTemplateOnCreateProps): CollectionBeforeOperationHook =>
  async ({ args, collection, operation, req }) => {
    if (operation !== "create" || !isRecord(args.data) || args.duplicateFromID !== undefined) {
      return args;
    }
    const asked = takenTemplateOf(req);
    if (asked === undefined) return args;
    const warn = warnerOf(req, asked, collection.slug);
    if (req.locale === EVERY_LOCALE) {
      warn("it is applied to one locale at a time");
      return args;
    }
    const outcome = await templateRowsFor({
      payload: req.payload,
      user: req.user,
      templatesSlug,
      asked,
      collection,
      captured,
      locale: req.locale ?? defaultLocale,
      defaultLocale,
    });
    if (!outcome.found) {
      warn(outcome.reason);
      return args;
    }
    if (
      outcome.tenant !== undefined &&
      belongsToAnotherTenant(outcome.tenant, await tenantOfTheDocument(collection, args.data, req))
    ) {
      warn(ANOTHER_TENANT);
      return args;
    }
    if (outcome.skipped > 0) {
      req.payload.logger.warn(
        `[presets] page template "${asked}" left out ${outcome.skipped} rows of blocks that ${collection.slug} does not allow`
      );
    }
    const data = Object.entries(outcome.rows).reduce<Row>(
      (target, [path, rows]) => setAtPath(target, path, rows),
      args.data
    );
    return { ...args, data };
  };
