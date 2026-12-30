import type { CollectionSlug, FlattenedField, PayloadRequest } from "payload";
import { hasDraftsEnabled } from "payload/shared";

export type PublishedFieldValue = boolean | number | string | object | null;

const TYPE_OF_SCALAR: Record<string, string> = {
  checkbox: "boolean",
  date: "string",
  email: "string",
  number: "number",
  radio: "string",
  select: "string",
  text: "string",
  textarea: "string",
};

const valuesByLocale = (name: string, value: unknown, localeCodes: readonly string[]) => {
  if (value === null) return [];
  const isByLocale =
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((code) => localeCodes.includes(code));
  if (!isByLocale) {
    throw new TypeError(
      `[guard] updatePublishedWithoutDraft(): "${name}" is localized and takes an object with a value per locale`
    );
  }
  return Object.values(value);
};

const isLocalizedField = (field: FlattenedField, localeCodes: readonly string[]) =>
  "localized" in field && Boolean(field.localized) && localeCodes.length > 0;

const storedFieldAt = (
  fields: readonly FlattenedField[],
  localeCodes: readonly string[],
  path: string
): FlattenedField | undefined => {
  const [name, ...rest] = path.split(".");
  const field = fields.find((candidate) => candidate.name === name);
  if (!field || field.type === "join" || ("virtual" in field && field.virtual)) {
    return undefined;
  }
  if (rest.length === 0) {
    return field;
  }
  return (field.type === "group" || field.type === "tab") && !isLocalizedField(field, localeCodes)
    ? storedFieldAt(field.flattenedFields, localeCodes, rest.join("."))
    : undefined;
};

type Row = Record<string, unknown>;

/** With the experimental `localizeStatus` a document has a status per locale. */
const hasStatus = (status: unknown, wanted: "draft" | "published") =>
  typeof status === "object" && status !== null
    ? Object.values(status).includes(wanted)
    : status === wanted;

const withValueAt = (row: Row, path: string, value: PublishedFieldValue): Row => {
  const [name = path, ...rest] = path.split(".");
  return {
    ...row,
    [name]:
      rest.length === 0 ? value : withValueAt((row[name] ?? {}) as Row, rest.join("."), value),
  };
};

const checkField = (
  fields: readonly FlattenedField[],
  localeCodes: readonly string[],
  path: string,
  value: unknown
) => {
  const field = storedFieldAt(fields, localeCodes, path);
  if (!field || field.type === "point") {
    throw new TypeError(
      `[guard] updatePublishedWithoutDraft() takes only stored fields outside rows and localized groups, and no points; "${path}" is not one`
    );
  }
  const scalarType = "hasMany" in field && field.hasMany ? undefined : TYPE_OF_SCALAR[field.type];
  const isLocalized = isLocalizedField(field, localeCodes);
  const values = isLocalized ? valuesByLocale(path, value, localeCodes) : [value];
  // oxlint-disable-next-line valid-typeof
  if (scalarType && values.some((entry) => entry != null && typeof entry !== scalarType)) {
    throw new TypeError(`[guard] updatePublishedWithoutDraft(): "${path}" takes a ${scalarType}`);
  }
};

// The Local API cannot change the published document without publishing the latest draft, so this writes the published row through the adapter, without hooks, validation or a new version.
export const updatePublishedWithoutDraft = async (
  req: PayloadRequest,
  {
    collection,
    id,
    data,
  }: { collection: string; id: number | string; data: Record<string, PublishedFieldValue> }
): Promise<boolean> => {
  const config = req.payload.collections[collection as CollectionSlug]?.config;
  if (!config) {
    throw new TypeError(`[guard] updatePublishedWithoutDraft(): no collection "${collection}"`);
  }
  const { localization } = req.payload.config;
  const localeCodes = localization ? localization.localeCodes : [];
  for (const [path, value] of Object.entries(data)) {
    checkField(config.flattenedFields, localeCodes, path, value);
  }
  // security-allow payload-db: the Local API cannot write the published document without publishing its draft or validating every other field
  const { db } = req.payload;
  const slug = collection as CollectionSlug;
  const published = await db.findOne<{ id: number | string; _status?: unknown }>({
    collection: slug,
    where: { id: { equals: id } },
    req,
  });
  if (!published || (hasDraftsEnabled(config) && !hasStatus(published._status, "published"))) {
    return false;
  }
  const withValues = (doc: Row) =>
    Object.entries(data).reduce<Row>((row, [path, value]) => withValueAt(row, path, value), doc);
  await db.updateOne({ collection: slug, id, data: withValues(published), req });
  if (!hasDraftsEnabled(config)) return true;
  // The next save starts from the latest version, so without this it would bring the old values back.
  const { docs } = await db.findVersions<Row>({
    collection: slug,
    where: { and: [{ parent: { equals: id } }, { latest: { equals: true } }] },
    limit: 1,
    pagination: false,
    req,
  });
  const [latest] = docs;
  if (latest && !hasStatus(latest.version._status, "draft")) {
    const versionData = { ...latest, version: withValues(latest.version) };
    await db.updateVersion({ collection: slug, id: latest.id, versionData, req });
  }
  return true;
};
