import type { CollectionConfig, Field, GlobalConfig } from "payload";
import { getComponentConfig } from "../path/getComponentPath";

export type EntityConfig = CollectionConfig | GlobalConfig;

type BaseField = Field & {
  name?: string | null | undefined;
};

type InjectableField = {
  type: string;
  fields?: Field[];
  tabs?: { name?: string; fields: Field[] }[];
  blocks?: { fields: Field[] }[];
  admin?: { components?: Record<string, unknown> };
  [key: string]: unknown;
};

const LABELED_FIELD_TYPES = new Set([
  "text",
  "number",
  "email",
  "textarea",
  "code",
  "date",
  "upload",
  "relationship",
  "select",
  "radio",
  "checkbox",
  "richText",
  "point",
  "json",
  "array",
  "group",
  "blocks",
]);

function buildPath(parentPath: string, segment: string): string {
  return parentPath ? `${parentPath}.${segment}` : segment;
}

function injectIntoField(field: Field, parentPath: string): Field {
  if (field.type === "ui") return field;

  const f = field as BaseField;
  const { name } = f;
  const currentPath = name ? buildPath(parentPath, name) : parentPath;

  let result: InjectableField = { ...f };

  if (Array.isArray(result.fields)) {
    result = {
      ...result,
      fields: result.fields.map((child) => injectIntoField(child, currentPath)),
    };
  }

  if (result.type === "tabs" && Array.isArray(result.tabs)) {
    result = {
      ...result,
      tabs: result.tabs.map((tab) => {
        const tabPath = tab.name ? buildPath(currentPath, tab.name) : currentPath;

        return {
          ...tab,
          fields: tab.fields.map((child) => injectIntoField(child, tabPath)),
        };
      }),
    };
  }

  if (result.type === "blocks" && Array.isArray(result.blocks)) {
    result = {
      ...result,
      blocks: result.blocks.map((block) => ({
        ...block,
        fields: block.fields.map((child) => injectIntoField(child, currentPath)),
      })),
    };
  }

  if (name && LABELED_FIELD_TYPES.has(result.type) && !result.admin?.components?.Label) {
    result = {
      ...result,
      admin: {
        ...result.admin,
        components: {
          ...result.admin?.components,
          Label: getComponentConfig({
            componentPath: "components/FieldCommentLabel",
            componentName: "FieldCommentLabel",
          }),
        },
      },
    };
  }

  return result as Field;
}

function injectIntoFields(fields: Field[], parentPath: string): Field[] {
  return fields.map((field) => injectIntoField(field, parentPath));
}

export function injectFieldCommentComponents<T extends EntityConfig>(entity: T): T {
  return {
    ...entity,
    fields: injectIntoFields(entity.fields, ""),
  } as T;
}
