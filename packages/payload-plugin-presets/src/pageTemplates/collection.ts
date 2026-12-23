import type { Guard } from "@focus-reactive/payload-plugin-guard";
import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionConfig,
  type CollectionSlug,
  type Field,
} from "payload";

import { ADMIN_GROUP, DEFAULT_PAGE_TEMPLATES_SLUG } from "../constants";
import { sanitizeContent } from "./snapshot";
import type { CapturedField, PageTemplatesOptions } from "./types";

interface Args {
  guard: Guard<never>;
  options: PageTemplatesOptions;
  captured: Record<string, CapturedField[]>;
  localeCodes: readonly string[] | undefined;
  mediaCollection: string;
}

const keepCapturedContent =
  (
    captured: Record<string, CapturedField[]>,
    localeCodes: readonly string[] | undefined
  ): CollectionBeforeChangeHook =>
  ({ data, operation, originalDoc }) => {
    const collection: unknown =
      operation === "update" ? (originalDoc?.collection ?? data.collection) : data.collection;
    if (typeof collection !== "string") return data;
    const fields = Object.hasOwn(captured, collection) ? captured[collection] : undefined;
    if (fields === undefined) {
      throw new APIError(`Page templates are not enabled for "${collection}"`, 400);
    }
    const kept = { ...data, collection };
    return data.content === undefined
      ? kept
      : { ...kept, content: sanitizeContent(data.content, fields, localeCodes) };
  };

export const createPageTemplatesCollection = ({
  guard,
  options,
  captured,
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
    { name: "content", type: "json", required: true, admin: { hidden: true } },
  ];

  return guard.collection({
    slug,
    labels,
    admin: {
      useAsTitle: "name",
      defaultColumns: ["name", "preview", "collection", "updatedAt"],
      group: ADMIN_GROUP,
      ...overrides.admin,
    },
    fields: overrides.fields ? overrides.fields(defaultFields) : defaultFields,
    hooks: {
      ...overrides.hooks,
      beforeChange: [
        keepCapturedContent(captured, localeCodes),
        ...(overrides.hooks?.beforeChange ?? []),
      ],
    },
  });
};
