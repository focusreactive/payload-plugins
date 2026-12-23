import type { CollectionConfig } from "payload";

import { getPluginComponentPath } from "../componentPath";
import { applyPageTemplateOnCreate } from "./applyOnCreate";
import type { PageTemplatesClientConfig } from "./types";

type ComponentPathOf = (componentName: string) => string;

const appended = <T>(existing: T[] | undefined, added: T): T[] => [...(existing ?? []), added];

const withPageTemplateComponents = (
  collection: CollectionConfig,
  pathOf: ComponentPathOf
): CollectionConfig => ({
  ...collection,
  admin: {
    ...collection.admin,
    components: {
      ...collection.admin?.components,
      listMenuItems: appended(
        collection.admin?.components?.listMenuItems,
        pathOf("NewFromPageTemplate")
      ),
      edit: {
        ...collection.admin?.components?.edit,
        editMenuItems: appended(
          collection.admin?.components?.edit?.editMenuItems,
          pathOf("SaveAsPageTemplate")
        ),
        beforeDocumentControls: appended(
          collection.admin?.components?.edit?.beforeDocumentControls,
          pathOf("ApplyPageTemplateOnCreate")
        ),
      },
    },
  },
});

const withPageTemplateOnCreate = (
  collection: CollectionConfig,
  client: PageTemplatesClientConfig,
  defaultLocale: string | undefined
): CollectionConfig => ({
  ...collection,
  hooks: {
    ...collection.hooks,
    beforeValidate: appended(
      collection.hooks?.beforeValidate,
      applyPageTemplateOnCreate({
        templatesSlug: client.slug,
        captured: client.collections[collection.slug] ?? [],
        defaultLocale,
      })
    ),
  },
});

export const wirePageTemplates = (
  collections: CollectionConfig[],
  client: PageTemplatesClientConfig | undefined,
  packageName: string | undefined,
  defaultLocale: string | undefined
): CollectionConfig[] => {
  if (!client) return collections;
  const pathOf: ComponentPathOf = (componentName) =>
    getPluginComponentPath(packageName, `components/pageTemplates/${componentName}`, componentName);
  return collections.map((collection) =>
    Object.hasOwn(client.collections, collection.slug)
      ? withPageTemplateOnCreate(
          withPageTemplateComponents(collection, pathOf),
          client,
          defaultLocale
        )
      : collection
  );
};
