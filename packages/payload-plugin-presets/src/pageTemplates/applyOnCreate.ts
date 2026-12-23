import type {
  CollectionBeforeOperationHook,
  CollectionBeforeValidateHook,
  Operation,
  PayloadRequest,
} from "payload";

import { EVERY_LOCALE, PAGE_TEMPLATE_QUERY_KEY } from "../constants";
import { type DocumentId, isRecord } from "../documentValues";
import { setAtPath } from "./snapshot";
import { ANOTHER_TENANT, belongsToAnotherTenant, templateRowsFor } from "./templateRows";
import type { PageTemplateOnCreateProps, Row } from "./types";

const TEMPLATE_TAKEN = "presetsPageTemplateTaken";

const APPLIED_TEMPLATE = Symbol("presetsAppliedPageTemplate");

interface AppliedTemplate {
  asked: string;
  tenant: DocumentId | undefined;
  paths: string[];
}

type AppliedData = Row & { [APPLIED_TEMPLATE]?: AppliedTemplate };

export interface PageTemplateOnCreateHooks {
  beforeOperation: CollectionBeforeOperationHook;
  beforeValidate: CollectionBeforeValidateHook;
}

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

export const pageTemplateOnCreateHooks = ({
  templatesSlug,
  captured,
  defaultLocale,
}: PageTemplateOnCreateProps): PageTemplateOnCreateHooks => ({
  beforeOperation: async ({ args, collection, operation, req }) => {
    if (operation !== "create" || !isRecord(args.data)) return args;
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
    if (outcome.skipped > 0) {
      req.payload.logger.warn(
        `[presets] page template "${asked}" left out ${outcome.skipped} rows of blocks that ${collection.slug} does not allow`
      );
    }
    const data = Object.entries(outcome.rows).reduce<Row>(
      (target, [path, rows]) => setAtPath(target, path, rows),
      args.data
    );
    const applied: AppliedTemplate = {
      asked,
      tenant: outcome.tenant,
      paths: Object.keys(outcome.rows),
    };
    return { ...args, data: { ...data, [APPLIED_TEMPLATE]: applied } };
  },
  beforeValidate: ({ collection, data, req }) => {
    if (!isRecord(data)) return data;
    const { [APPLIED_TEMPLATE]: applied, ...rest } = data as AppliedData;
    if (applied === undefined) return data;
    if (!belongsToAnotherTenant(applied.tenant, rest)) return rest;
    warnerOf(req, applied.asked, collection.slug)(ANOTHER_TENANT);
    return applied.paths.reduce<Row>((target, path) => setAtPath(target, path, []), rest);
  },
});
