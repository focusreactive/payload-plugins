import type { PlainObject } from "../../shared/plainObject.js";

import { getFieldPaths } from "payload/shared";

import { isPlainObject } from "../../shared/plainObject.js";
import { listOf } from "../../shared/rowsFieldSchema.js";

export type FieldInTheSchema = { field: PlainObject; schemaPath: string };

type Place = { parentIndexPath: string; parentSchemaPath: string };

type FieldOfPayload = Parameters<typeof getFieldPaths>[0]["field"];

const HOLDERS_WITHOUT_A_NAME: ReadonlySet<unknown> = new Set(["row", "collapsible", "group"]);

const pathsOf = (field: PlainObject, index: number, place: Place) =>
  getFieldPaths({ field: field as unknown as FieldOfPayload, index, ...place });

const namedFieldInTabs = (tabs: readonly unknown[], name: string, place: Place) => {
  for (const [index, tab] of tabs.entries()) {
    if (!isPlainObject(tab)) continue;
    const field = { ...tab, type: "tab" };
    const { indexPath, schemaPath } = pathsOf(field, index, place);
    if (tab.name === name) return { field, schemaPath };
    const found: FieldInTheSchema | null =
      typeof tab.name === "string"
        ? null
        : namedFieldAt(listOf(tab.fields), name, {
            parentIndexPath: indexPath,
            parentSchemaPath: schemaPath,
          });
    if (found) return found;
  }
  return null;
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
    const inside: Place = { parentIndexPath: indexPath, parentSchemaPath: schemaPath };
    const found =
      field.type === "tabs"
        ? namedFieldInTabs(listOf(field.tabs), name, inside)
        : HOLDERS_WITHOUT_A_NAME.has(field.type) &&
          namedFieldAt(listOf(field.fields), name, inside);
    if (found) return found;
  }
  return null;
}
