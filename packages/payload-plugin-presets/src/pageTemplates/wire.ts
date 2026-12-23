import type { CollectionConfig, Field } from "payload";

import { getPluginComponentPath } from "../componentPath";
import { PAGE_TEMPLATE_FIELD } from "../constants";
import { pageTemplateOnCreateHooks } from "./applyOnCreate";
import type { PageTemplateOnCreateProps, PageTemplatesClientConfig } from "./types";

type ComponentPathOf = (componentName: string, entry?: "client" | "rsc") => string;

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
      },
    },
  },
});

const pageTemplateOnCreateField = (
  pathOf: ComponentPathOf,
  serverProps: PageTemplateOnCreateProps
): Field => {
  return {
    name: PAGE_TEMPLATE_FIELD,
    type: "ui",
    admin: {
      disableBulkEdit: true,
      disableListColumn: true,
      components: { Field: { path: pathOf("ApplyPageTemplateOnCreate", "rsc"), serverProps } },
    },
  };
};

const withPageTemplateOnCreate = (
  collection: CollectionConfig,
  client: PageTemplatesClientConfig,
  defaultLocale: string | undefined,
  pathOf: ComponentPathOf
): CollectionConfig => {
  const onCreate: PageTemplateOnCreateProps = {
    templatesSlug: client.slug,
    captured: client.collections[collection.slug] ?? [],
    ...(defaultLocale !== undefined && { defaultLocale }),
  };
  const { beforeOperation, beforeValidate } = pageTemplateOnCreateHooks(onCreate);
  return {
    ...collection,
    fields: appended(collection.fields, pageTemplateOnCreateField(pathOf, onCreate)),
    hooks: {
      ...collection.hooks,
      beforeOperation: appended(collection.hooks?.beforeOperation, beforeOperation),
      beforeValidate: appended(collection.hooks?.beforeValidate, beforeValidate),
    },
  };
};

export const wirePageTemplates = (
  collections: CollectionConfig[],
  client: PageTemplatesClientConfig | undefined,
  packageName: string | undefined,
  defaultLocale: string | undefined
): CollectionConfig[] => {
  if (!client) return collections;
  const pathOf: ComponentPathOf = (componentName, entry) =>
    getPluginComponentPath(
      packageName,
      `components/pageTemplates/${componentName}`,
      componentName,
      entry
    );
  return collections.map((collection) =>
    Object.hasOwn(client.collections, collection.slug)
      ? withPageTemplateOnCreate(
          withPageTemplateComponents(collection, pathOf),
          client,
          defaultLocale,
          pathOf
        )
      : collection
  );
};
