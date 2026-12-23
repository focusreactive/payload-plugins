import type { CollectionSlug, UIFieldServerProps } from "payload";

import { askedTemplateOfCreateForm } from "../../pageTemplates/applyOnCreate";
import { applicableTo, templateRowsFor } from "../../pageTemplates/templateRows";
import type { PageTemplateOnCreateProps } from "../../pageTemplates/types";
import { fieldSchemaPathsOf } from "../../pageTemplates/fieldSchemaPaths";
import { PageTemplateRowsApplier } from "./PageTemplateRowsApplier";

type Props = Pick<UIFieldServerProps, "collectionSlug" | "data" | "operation" | "req"> &
  PageTemplateOnCreateProps;

export async function ApplyPageTemplateOnCreate({
  collectionSlug,
  data,
  operation,
  req,
  templatesSlug,
  captured,
  defaultLocale,
}: Props) {
  const asked = askedTemplateOfCreateForm({ operation, req });
  const collection = req.payload.collections[collectionSlug as CollectionSlug]?.config;
  if (asked === undefined || !collection) return null;
  const outcome = applicableTo(
    await templateRowsFor({
      payload: req.payload,
      user: req.user,
      templatesSlug,
      asked,
      collection,
      captured,
      locale: req.locale ?? defaultLocale,
      defaultLocale,
    }),
    data ?? {}
  );
  if (!outcome.found) {
    return <PageTemplateRowsApplier templateId={asked} problem={outcome.problem} />;
  }
  return (
    <PageTemplateRowsApplier
      templateId={asked}
      name={outcome.name}
      rows={outcome.rows}
      schemaPaths={fieldSchemaPathsOf(
        collection.slug,
        collection.fields,
        Object.keys(outcome.rows)
      )}
      skipped={outcome.skipped}
    />
  );
}
