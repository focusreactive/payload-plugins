import type { Block, CollectionConfig } from "payload";

import { DEFAULT_SLUG_FIELD } from "../constants";
import type { CollectionABConfig } from "../types/config";
import { type DataField, dataFieldsOf } from "../utils/fieldPaths";

const MODES: ReadonlySet<unknown> = new Set(["readOnly", "hidden"]);

const isWithin = (path: string, parent: string) => path === parent || path.startsWith(`${parent}.`);

const hasAfterRead = (field: DataField["field"]) =>
  "hooks" in field && Boolean(field.hooks?.afterRead?.length);

const problemOfField = (
  { path, field, rowsFieldPath, localizedParentPath }: DataField,
  all: readonly DataField[]
) => {
  if (rowsFieldPath) {
    return `is inside the rows of "${rowsFieldPath}", which have no match in another document; list "${rowsFieldPath}" to inherit it whole`;
  }
  if (localizedParentPath) {
    return `is inside the localized "${localizedParentPath}"; list "${localizedParentPath}" to inherit it whole`;
  }
  if (!("type" in field)) {
    return "is a tab; list the fields inside it";
  }
  if (field.type === "ui" || field.type === "join" || ("virtual" in field && field.virtual)) {
    return "stores no value";
  }
  for (const { path: innerPath, field: inner } of all.filter((entry) =>
    isWithin(entry.path, path)
  )) {
    const subject = innerPath === path ? "is" : `holds "${innerPath}", which is`;
    if ("unique" in inner && inner.unique) {
      return `${subject} unique, so two documents cannot share its value`;
    }
    if (hasAfterRead(inner)) {
      return `${subject} changed by an afterRead hook, so the stored value cannot be copied`;
    }
    if ("type" in inner && inner.type === "point") {
      return `${subject} a point, which is stored in another form than it is read`;
    }
  }
  const parent = all.find((entry) => isWithin(path, entry.path) && hasAfterRead(entry.field));
  if (parent) {
    return `is inside "${parent.path}", which an afterRead hook changes, so the stored value cannot be copied`;
  }
  return null;
};

const problemOfIndex = ({ indexes = [] }: CollectionConfig, path: string) => {
  const index = indexes.find(
    ({ fields, unique }) => unique && fields.some((indexed) => isWithin(indexed, path))
  );
  return index
    ? `is part of the unique index on ${index.fields.join(", ")}, so two documents cannot share its value`
    : null;
};

export const problemOfTenantField = (
  collection: CollectionConfig,
  { tenantField }: CollectionABConfig,
  sharedBlocks: readonly Block[] | undefined
) => {
  const found = dataFieldsOf(collection.fields, sharedBlocks).find(
    ({ path }) => path === tenantField
  );
  if (!found) return null;
  const { field, localizedParentPath, rowsFieldPath } = found;
  const isSingle =
    !rowsFieldPath &&
    !localizedParentPath &&
    !("localized" in field && field.localized) &&
    !("hasMany" in field && field.hasMany) &&
    !("relationTo" in field && Array.isArray(field.relationTo));
  return isSingle
    ? null
    : `tenantField: "${tenantField}" can hold more than one tenant; use a relationship to one collection, not localized and without hasMany`;
};

export const problemsOfInheritedFields = (
  collection: CollectionConfig,
  { inheritedFields = {}, slugField = DEFAULT_SLUG_FIELD, tenantField }: CollectionABConfig,
  sharedBlocks: readonly Block[] | undefined
): string[] => {
  const all = dataFieldsOf(collection.fields, sharedBlocks);
  const paths = Object.keys(inheritedFields);
  return Object.entries(inheritedFields).flatMap(([path, mode]) => {
    const found = all.find((entry) => entry.path === path);
    const listedParent = paths.find((other) => other !== path && isWithin(path, other));
    const problem = !MODES.has(mode)
      ? `takes "readOnly" or "hidden", not ${JSON.stringify(mode)}`
      : path === slugField
        ? "is the slug: a variant has its own, and the plugin already locks it; remove it from the list"
        : tenantField && (isWithin(tenantField, path) || isWithin(path, tenantField))
          ? "is the tenant field, which the plugin already keeps equal to the original's; remove it from the list"
          : listedParent
            ? `is already inherited with "${listedParent}"; remove one of them`
            : found
              ? (problemOfField(found, all) ?? problemOfIndex(collection, path))
              : "does not exist; if another plugin adds it, register abTestingPlugin after that plugin";
    return problem ? [`inheritedFields: "${path}" ${problem}`] : [];
  });
};
