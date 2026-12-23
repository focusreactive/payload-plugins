import type { CollectionSlug, UIFieldServerProps } from "payload";

import { askedTemplateOfCreateForm } from "../../pageTemplates/applyOnCreate";
import { templateRowsFor } from "../../pageTemplates/templateRows";
import type { PageTemplateOnCreateProps } from "../../pageTemplates/types";
import { PageTemplateRowsApplier } from "./PageTemplateRowsApplier";

type Props = Pick<UIFieldServerProps, "collectionSlug" | "data" | "id" | "operation" | "req"> &
  PageTemplateOnCreateProps;

export async function ApplyPageTemplateOnCreate({
  collectionSlug,
  data,
  id,
  operation,
  req,
  templatesSlug,
  captured,
  defaultLocale,
}: Props) {
  const asked = askedTemplateOfCreateForm({ id, operation, req });
  const collection = req.payload.collections[collectionSlug as CollectionSlug]?.config;
  if (asked === undefined || !collection) return null;
  const outcome = await templateRowsFor({
    payload: req.payload,
    user: req.user,
    templatesSlug,
    asked,
    collection,
    captured,
    locale: req.locale ?? defaultLocale,
    defaultLocale,
    data: data ?? {},
  });
  return outcome.found ? (
    <PageTemplateRowsApplier name={outcome.name} rows={outcome.rows} skipped={outcome.skipped} />
  ) : (
    <PageTemplateRowsApplier problem={outcome.problem} />
  );
}
