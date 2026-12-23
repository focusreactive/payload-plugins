import type { CollectionBeforeValidateHook, Operation, PayloadRequest } from "payload";

import { PAGE_TEMPLATE_QUERY_KEY } from "../constants";
import { isRecord } from "../documentValues";
import { setAtPath } from "./snapshot";
import { EVERY_LOCALE, templateRowsFor } from "./templateRows";
import type { PageTemplateOnCreateProps, Row } from "./types";

export const askedTemplateOf = (req: Pick<PayloadRequest, "query">): string | undefined => {
  const asked: unknown = req.query?.[PAGE_TEMPLATE_QUERY_KEY];
  return typeof asked === "string" && asked !== "" ? asked : undefined;
};

export const askedTemplateOfCreateForm = ({
  id,
  operation,
  req,
}: {
  id: unknown;
  operation: Operation;
  req: Pick<PayloadRequest, "locale" | "query">;
}): string | undefined =>
  id === undefined && operation === "create" && req.locale !== EVERY_LOCALE
    ? askedTemplateOf(req)
    : undefined;

export const applyPageTemplateOnCreate =
  ({
    templatesSlug,
    captured,
    defaultLocale,
  }: PageTemplateOnCreateProps): CollectionBeforeValidateHook =>
  async ({ collection, data, operation, req }) => {
    const asked = askedTemplateOf(req);
    if (operation !== "create" || !isRecord(data) || asked === undefined) return data;
    const warn = (message: string) =>
      req.payload.logger.warn(`[presets] page template "${asked}" ${message}`);
    if (req.locale === EVERY_LOCALE) {
      warn(`is not applied to ${collection.slug}: it is applied to one locale at a time`);
      return data;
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
      data,
    });
    if (!outcome.found) {
      warn(`is not applied to ${collection.slug}: ${outcome.reason}`);
      return data;
    }
    if (outcome.skipped > 0) {
      warn(`left out ${outcome.skipped} rows of blocks that ${collection.slug} does not allow`);
    }
    return Object.entries(outcome.rows).reduce<Row>(
      (target, [path, rows]) => setAtPath(target, path, rows),
      data
    );
  };
