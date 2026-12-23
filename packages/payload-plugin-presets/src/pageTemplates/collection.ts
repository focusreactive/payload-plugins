import type { Guard } from "@focus-reactive/payload-plugin-guard";
import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type CollectionSlug,
  type Field,
  type RelationshipField,
} from "payload";

import { ADMIN_GROUP, DEFAULT_PAGE_TEMPLATES_SLUG } from "../constants";
import { sanitizeContent } from "./snapshot";
import type { CapturedField, PageTemplatesOptions } from "./types";

const TENANT_FIELD_NAME = "tenant";

interface Args {
  guard: Guard<never>;
  options: PageTemplatesOptions;
  captured: Record<string, CapturedField[]>;
  targets: CollectionConfig[];
  localeCodes: readonly string[] | undefined;
  mediaCollection: string;
}

const isTenantField = (field: Field): field is RelationshipField =>
  field.type === "relationship" && field.name === TENANT_FIELD_NAME;

const tenantFieldOf = (targets: CollectionConfig[]): Field[] => {
  const tenant = targets.flatMap(({ fields }) => fields).find(isTenantField);
  return tenant
    ? [
        {
          name: TENANT_FIELD_NAME,
          type: "relationship",
          relationTo: tenant.relationTo,
          admin: { position: "sidebar" },
        } as RelationshipField,
      ]
    : [];
};

const keepCapturedContent =
  (
    captured: Record<string, CapturedField[]>,
    localeCodes: readonly string[] | undefined
  ): CollectionBeforeChangeHook =>
  ({ data, originalDoc }) => {
    const collection = data.collection ?? originalDoc?.collection;
    const fields = typeof collection === "string" ? captured[collection] : undefined;
    if (fields === undefined) {
      throw new APIError(`Page templates are not enabled for "${String(collection)}"`, 400);
    }
    return data.content === undefined
      ? data
      : { ...data, content: sanitizeContent(data.content, fields, localeCodes) };
  };

export const createPageTemplatesCollection = ({
  guard,
  options,
  captured,
  targets,
  localeCodes,
  mediaCollection,
}: Args): CollectionConfig => {
  const {
    slug = DEFAULT_PAGE_TEMPLATES_SLUG,
    labels = {
      singular: { en: "Page template", es: "Plantilla de página" },
      plural: { en: "Page templates", es: "Plantillas de página" },
    },
    overrides = {},
  } = options;

  const defaultFields: Field[] = [
    {
      name: "name",
      type: "text",
      required: true,
      localized: localeCodes !== undefined,
      label: { en: "Name", es: "Nombre" },
    },
    {
      name: "preview",
      type: "upload",
      relationTo: mediaCollection as CollectionSlug,
      label: { en: "Preview", es: "Vista previa" },
    },
    {
      name: "collection",
      type: "select",
      required: true,
      options: options.collections.map((value) => ({ label: value, value })),
      admin: { readOnly: true, position: "sidebar" },
    },
    ...tenantFieldOf(targets),
    { name: "content", type: "json", required: true, admin: { hidden: true } },
  ];

  return guard.collection({
    slug,
    labels,
    admin: {
      useAsTitle: "name",
      defaultColumns: ["name", "preview", "collection", "updatedAt"],
      group: ADMIN_GROUP,
      hidden: false,
      ...overrides.admin,
    },
    fields: overrides.fields ? overrides.fields(defaultFields) : defaultFields,
    timestamps: true,
    hooks: {
      ...overrides.hooks,
      beforeChange: [
        keepCapturedContent(captured, localeCodes),
        ...(overrides.hooks?.beforeChange ?? []),
      ],
    },
  });
};
