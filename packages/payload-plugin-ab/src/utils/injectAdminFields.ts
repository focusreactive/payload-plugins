import type { CollectionConfig, Field, FieldHook, Where } from "payload";
import type { CollectionABConfig } from "../types/config";
import { isValidPercentage } from "./percentage";
import {
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  AB_PENDING_PERCENTAGES_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";

const VARIANTS_FIELD_PATH = "@focus-reactive/payload-plugin-ab/admin/VariantsField#VariantsField";

function isVariant(data: Record<string, unknown>): boolean {
  return Boolean(data[AB_VARIANT_OF_FIELD]);
}

/** Patch a top-level field to be hidden on variant documents. */
function hideOnVariant(field: Field): Field {
  return {
    ...field,
    admin: {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...(field as any).admin,
      condition: (data: Record<string, unknown>) => !isVariant(data),
    },
  } as Field;
}

/**
 * Find a field by name and patch it. Returns the new fields array.
 *
 * Looks through containers that add no data level (row, collapsible, unnamed group, unnamed tab),
 * because a field inside them still lives at the document's top level. Named groups, named tabs,
 * arrays and blocks are not entered: a field there has a different data path.
 */
function patchField(fields: Field[], name: string, patcher: (f: Field) => Field): Field[] {
  return fields.map((f) => {
    if ("name" in f && f.name === name) return patcher(f);
    if (f.type === "row" || f.type === "collapsible" || (f.type === "group" && !("name" in f))) {
      return { ...f, fields: patchField(f.fields, name, patcher) } as Field;
    }
    if (f.type === "tabs") {
      return {
        ...f,
        tabs: f.tabs.map((tab) =>
          "name" in tab ? tab : { ...tab, fields: patchField(tab.fields, name, patcher) }
        ),
      } as Field;
    }
    return f;
  });
}

export function injectAdminFields(
  collection: CollectionConfig,
  abConfig: CollectionABConfig,
  hooks: { variantLink: FieldHook; pendingPercentages: FieldHook }
): CollectionConfig {
  const slugField = abConfig.slugField ?? DEFAULT_SLUG_FIELD;

  const variantOfField: Field = {
    name: AB_VARIANT_OF_FIELD,
    type: "relationship",
    relationTo: collection.slug,
    label: "Variant of",
    admin: {
      position: "sidebar",
      readOnly: true,
      condition: (data: Record<string, unknown>) => isVariant(data),
      description: "The original page this variant belongs to.",
    },
    hooks: { beforeDuplicate: [() => null], beforeValidate: [hooks.variantLink] },
  };

  const passPercentageField: Field = {
    name: AB_PASS_PERCENTAGE_FIELD,
    type: "number",
    validate: (value: unknown) =>
      value == null ||
      isValidPercentage(value) ||
      `A variant takes a whole percentage from 1 to ${AB_MAX_VARIANT_TOTAL}.`,
    admin: {
      hidden: true,
    },
    hooks: { beforeDuplicate: [() => null] },
  };

  const variantsUiField: Field = {
    name: "_abVariants",
    type: "ui",
    admin: {
      position: "sidebar",
      condition: (data: Record<string, unknown>) => !isVariant(data),
      components: {
        Field: VARIANTS_FIELD_PATH,
      },
    },
  };

  const pendingPercentagesField: Field = {
    name: AB_PENDING_PERCENTAGES_FIELD,
    type: "json",
    virtual: true,
    admin: {
      hidden: true,
      readOnly: false,
      condition: (data: Record<string, unknown>) => !isVariant(data),
    },
    hooks: { beforeValidate: [hooks.pendingPercentages] },
  };

  // Hide slug on variant pages (auto-generated slug must not be changed manually).
  let patchedFields = patchField(collection.fields ?? [], slugField, hideOnVariant);

  // Hide tenantField on variant pages; the variant link hook keeps it equal to the parent's.
  if (abConfig.tenantField) {
    const [topLevelTenantFieldName = abConfig.tenantField] = abConfig.tenantField.split(".");
    patchedFields = patchField(patchedFields, topLevelTenantFieldName, hideOnVariant);
  }

  // Assemble: pass percentage first (hidden), then user fields, then sidebar UI last.
  const newFields: Field[] = [
    passPercentageField,
    ...patchedFields,
    variantOfField,
    pendingPercentagesField,
    variantsUiField,
  ];

  // Patch admin.baseListFilter to exclude variant docs from the collection list view.
  const existingBaseListFilter = collection.admin?.baseListFilter;
  const newBaseListFilter = existingBaseListFilter
    ? async (...args: Parameters<NonNullable<typeof existingBaseListFilter>>): Promise<Where> => {
        const existing = await existingBaseListFilter(...args);
        return {
          and: [existing ?? {}, { [AB_VARIANT_OF_FIELD]: { exists: false } }],
        };
      }
    : (): Where => ({ [AB_VARIANT_OF_FIELD]: { exists: false } });

  return {
    ...collection,
    fields: newFields,
    admin: {
      ...collection.admin,
      baseListFilter: newBaseListFilter,
    },
  };
}
