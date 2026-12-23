import type { CollectionConfig } from "payload";

type ComponentPathOf = (componentName: string) => string;

const appended = <T>(existing: T[] | undefined, added: T): T[] => [...(existing ?? []), added];

export const withPageTemplateComponents = (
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
