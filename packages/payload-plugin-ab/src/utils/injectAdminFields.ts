import type { CollectionConfig, Condition, Field, FieldHook, Where } from "payload";
import type { CollectionABConfig } from "../types/config";
import { patchField } from "./fieldPaths";
import { isVariant } from "./isVariant";
import { isValidPercentage } from "./percentage";
import {
  AB_MAX_VARIANT_TOTAL,
  AB_PASS_PERCENTAGE_FIELD,
  AB_VARIANT_OF_FIELD,
  AB_PENDING_PERCENTAGES_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";

const VARIANTS_FIELD_PATH = "@focus-reactive/payload-plugin-ab/admin/VariantsField#VariantsField";

function hideOnVariant(field: Field): Field {
  const ownCondition = field.admin?.condition;
  return {
    ...field,
    admin: {
      ...field.admin,
      condition: (...args: Parameters<Condition>) =>
        !isVariant(args[0]) && (ownCondition?.(...args) ?? true),
    },
  } as Field;
}

const withVariantLock = (field: Field, lock: FieldHook) =>
  ({
    ...field,
    hooks: {
      ...("hooks" in field && field.hooks),
      beforeChange: [...(("hooks" in field && field.hooks?.beforeChange) || []), lock],
    },
  }) as Field;

export function injectAdminFields(
  collection: CollectionConfig,
  abConfig: CollectionABConfig,
  {
    hooks,
    lockOnVariants,
  }: {
    hooks: {
      variantLink: FieldHook;
      pendingPercentages: FieldHook;
      slugLock: FieldHook;
      inheritedLock: (path: string) => FieldHook;
    };
    lockOnVariants: (field: Field) => Field;
  }
): CollectionConfig {
  const slugField = abConfig.slugField ?? DEFAULT_SLUG_FIELD;
  const inheritedFields = Object.entries(abConfig.inheritedFields ?? {});

  const variantOfField: Field = {
    name: AB_VARIANT_OF_FIELD,
    type: "relationship",
    relationTo: collection.slug,
    label: "Variant of",
    admin: {
      position: "sidebar",
      readOnly: true,
      condition: (data: Record<string, unknown>) => isVariant(data),
      description: inheritedFields.some(([, mode]) => mode === "readOnly")
        ? "The original page this variant belongs to. Disabled fields take their values from it."
        : "The original page this variant belongs to.",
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

  let patchedFields = patchField(collection.fields ?? [], slugField, (field) =>
    lockOnVariants(withVariantLock(hideOnVariant(field), hooks.slugLock))
  );

  // Hide tenantField on variant pages; the variant link hook keeps it equal to the parent's.
  if (abConfig.tenantField) {
    const [topLevelTenantFieldName = abConfig.tenantField] = abConfig.tenantField.split(".");
    patchedFields = patchField(patchedFields, topLevelTenantFieldName, hideOnVariant);
  }

  for (const [path, mode] of inheritedFields) {
    patchedFields = patchField(patchedFields, path, (field) =>
      lockOnVariants(
        withVariantLock(mode === "hidden" ? hideOnVariant(field) : field, hooks.inheritedLock(path))
      )
    );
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
