import { getFieldPaths } from "payload/shared";

interface SchemaField {
  name?: unknown;
  type?: unknown;
  fields?: readonly SchemaField[];
  tabs?: readonly SchemaField[];
}

interface Place {
  parentIndexPath: string;
  parentSchemaPath: string;
}

type FieldOfPayload = Parameters<typeof getFieldPaths>[0]["field"];

const CONTAINER_TYPES: ReadonlySet<unknown> = new Set(["collapsible", "group", "row", "tab"]);

const fieldsInside = (field: SchemaField): readonly SchemaField[] => {
  if (field.type === "tabs") return (field.tabs ?? []).map((tab) => ({ ...tab, type: "tab" }));
  return CONTAINER_TYPES.has(field.type) ? (field.fields ?? []) : [];
};

const schemaPathIn = (
  fields: readonly SchemaField[],
  segments: readonly string[],
  place: Place
): string | undefined => {
  const [segment, ...rest] = segments;
  for (const [index, field] of fields.entries()) {
    const { indexPath, schemaPath } = getFieldPaths({
      field: field as FieldOfPayload,
      index,
      ...place,
    });
    const inside: Place = { parentIndexPath: indexPath, parentSchemaPath: schemaPath };
    if (typeof field.name !== "string") {
      const found = schemaPathIn(fieldsInside(field), segments, inside);
      if (found !== undefined) return found;
    } else if (field.name === segment) {
      return rest.length === 0 ? schemaPath : schemaPathIn(fieldsInside(field), rest, inside);
    }
  }
  return undefined;
};

export const fieldSchemaPathsOf = (
  collectionSlug: string,
  fields: readonly SchemaField[],
  paths: readonly string[]
): Record<string, string> =>
  Object.fromEntries(
    paths.flatMap((path) => {
      const schemaPath = schemaPathIn(fields, path.split("."), {
        parentIndexPath: "",
        parentSchemaPath: collectionSlug,
      });
      return schemaPath === undefined ? [] : [[path, schemaPath] as const];
    })
  );
