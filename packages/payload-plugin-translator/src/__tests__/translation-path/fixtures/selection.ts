import { translatableFields } from "../../../core/domain/content-projection/translatableFields";
import { translationLanguages } from "../../../server/features/_lib/index";
import type { FieldLike } from "../../../core/kernel/field-traversal/index";
import type { IdPath } from "../../../core/domain/content-projection/idPath";

export const everySelectableAddress = (
  doc: Record<string, unknown>,
  schema: FieldLike[]
): IdPath[] =>
  translatableFields(doc, schema, translationLanguages()).map((field) => field.address);
