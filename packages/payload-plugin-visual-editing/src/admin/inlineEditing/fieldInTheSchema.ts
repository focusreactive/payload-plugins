import type { PlainObject } from "../../shared/plainObject.js";

import { getFieldPaths } from "payload/shared";

import { isPlainObject } from "../../shared/plainObject.js";
import { listOf } from "../../shared/rowsFieldSchema.js";

export type FieldInTheSchema = { field: PlainObject; schemaPath: string };

type Place = { parentIndexPath: string; parentSchemaPath: string };

type FieldOfPayload = Parameters<typeof getFieldPaths>[0]["field"];

const HOLDERS_WITHOUT_A_NAME: ReadonlySet<unknown> = new Set([
  "row",
  "collapsible",
  "group",
  "tab",
]);

const pathsOf = (field: PlainObject, index: number, place: Place) =>
  getFieldPaths({ field: field as unknown as FieldOfPayload, index, ...place });

const fieldsInside = (field: PlainObject): readonly unknown[] => {
  if (field.type === "tabs") {
    return listOf(field.tabs).map((tab) => (isPlainObject(tab) ? { ...tab, type: "tab" } : tab));
  }
  return HOLDERS_WITHOUT_A_NAME.has(field.type) ? listOf(field.fields) : [];
};

export function namedFieldAt(
  fields: readonly unknown[],
  name: string,
  place: Place
): FieldInTheSchema | null {
  for (const [index, field] of fields.entries()) {
    if (!isPlainObject(field)) continue;
    const { indexPath, schemaPath } = pathsOf(field, index, place);
    if (field.name === name) return { field, schemaPath };
    if (typeof field.name === "string") continue;
    const found = namedFieldAt(fieldsInside(field), name, {
      parentIndexPath: indexPath,
      parentSchemaPath: schemaPath,
    });
    if (found) return found;
  }
  return null;
}
