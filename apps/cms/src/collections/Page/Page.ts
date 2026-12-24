import { createParentField, createBreadcrumbsField } from "@payloadcms/plugin-nested-docs";
import type { CollectionConfig } from "payload";

import { getSoleRelationId } from "@/dal/getSoleRelationId";
import { ADMIN_GROUPS } from "@/lib/config/adminGroups";
import {
  createLivePreviewEditComponents,
  createLivePreviewVersions,
} from "@/lib/config/livePreview";
import { generatePreviewPath } from "@/lib/utils/generatePreviewPath";
import { buildUrl } from "@/lib/utils/path/buildUrl";
import { PUBLIC_URL_FIELD_NAME, publicUrlField } from "@/lib/fields/publicUrlField";
import { createSharedSlugField } from "@/lib/fields/slugField";
import type { Page as PageType } from "@/payload-types";

import { createBasePageFields } from "./basePageFields";
import { fixBreadcrumbDocIds } from "./hooks/fixBreadcrumbDocIds";
import { syncCurrentBreadcrumbUrl } from "./hooks/syncCurrentBreadcrumbUrl";
import { indexPageEmbedding, deletePageEmbedding } from "./hooks/indexEmbedding";
import { rememberPublishedPath } from "./hooks/publishedPath";
import { revalidateDelete, revalidatePage } from "./hooks/revalidatePage";
import { validateReservedSlug, validateReservedPath } from "./hooks/validateReservedSlug";

export const Page: CollectionConfig<"page"> = {
  admin: {
    components: {
      edit: createLivePreviewEditComponents(),
    },
    defaultColumns: ["title", PUBLIC_URL_FIELD_NAME, "updatedAt"],
    group: ADMIN_GROUPS.content,
    livePreview: {
      url: ({ data, locale }) =>
        generatePreviewPath(
          buildUrl({
            collection: "page",
            breadcrumbs: data?.breadcrumbs,
            absolute: false,
            locale: locale.code ?? locale.fallbackLocale,
          })
        ),
    },
    preview: (data, { locale }) =>
      generatePreviewPath(
        buildUrl({
          collection: "page",
          breadcrumbs: data?.breadcrumbs as PageType["breadcrumbs"],
          absolute: false,
          locale,
        })
      ),
    useAsTitle: "title",
  },
  defaultPopulate: {
    breadcrumbs: true,
    slug: true,
    title: true,
  },
  fields: [
    {
      label: { en: "Title", es: "Título" },
      localized: true,
      name: "title",
      required: true,
      type: "text",
    },
    ...createBasePageFields({ startsWithSections: true }),
    createSharedSlugField("page"),
    publicUrlField(),
    createParentField("page", {
      admin: {
        position: "sidebar",
      },
      filterOptions: ({ id }) => ({
        ...(id ? { id: { not_equals: id } } : {}),
        slug: { not_equals: "home" },
      }),
    }),
    {
      admin: { position: "sidebar" },
      defaultValue: async ({ req }) => getSoleRelationId(req, "header"),
      label: { en: "Header", es: "Cabecera" },
      name: "header",
      relationTo: "header",
      type: "relationship",
    },
    {
      admin: { position: "sidebar" },
      defaultValue: async ({ req }) => getSoleRelationId(req, "footer"),
      label: { en: "Footer", es: "Pie de página" },
      name: "footer",
      relationTo: "footer",
      type: "relationship",
    },
    createBreadcrumbsField("page", {
      // Computed by nestedDocsPlugin from the parent chain; stays in form state, hooks,
      // live preview and the list "URL" column, but editors never need to touch it.
      admin: {
        hidden: true,
        position: "sidebar",
      },
      hooks: {
        beforeChange: [syncCurrentBreadcrumbUrl],
      },
      label: {
        en: "Page Breadcrumbs",
        es: "Breadcrumbs de la página",
      },
    }),
  ],
  folders: true,
  hooks: {
    afterChange: [revalidatePage, indexPageEmbedding],
    afterDelete: [revalidateDelete, deletePageEmbedding],
    beforeChange: [
      fixBreadcrumbDocIds,
      validateReservedSlug,
      validateReservedPath,
      rememberPublishedPath,
    ],
  },
  labels: {
    plural: {
      en: "Pages",
      es: "Páginas",
    },
    singular: {
      en: "Page",
      es: "Página",
    },
  },
  slug: "page",
  versions: createLivePreviewVersions(),
};
