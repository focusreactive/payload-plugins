import type { CollectionSlug, PayloadRequest } from "payload";

export type PublishedFieldValue = boolean | number | string | null;

const VALUE_TYPE_OF_FIELD: Record<string, string> = {
  checkbox: "boolean",
  date: "string",
  email: "string",
  number: "number",
  radio: "string",
  select: "string",
  text: "string",
  textarea: "string",
};

const checkField = (
  fields: readonly { name?: string; type: string; localized?: boolean; hasMany?: boolean }[],
  name: string,
  value: unknown
) => {
  const field = fields.find((candidate) => candidate.name === name);
  const valueType = field && !field.localized && !field.hasMany && VALUE_TYPE_OF_FIELD[field.type];
  if (!valueType) {
    throw new TypeError(
      `[guard] updatePublishedWithoutDraft() takes only top-level, unlocalized, single-value scalar fields; "${name}" is not one`
    );
  }
  if (value !== null && typeof value !== valueType) {
    throw new TypeError(`[guard] updatePublishedWithoutDraft(): "${name}" takes a ${valueType}`);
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
  const versions = config?.versions;
  if (!(config && typeof versions === "object" && versions.drafts)) {
    throw new TypeError(
      `[guard] updatePublishedWithoutDraft() is only for collections with drafts; use update() on "${collection}"`
    );
  }
  for (const [name, value] of Object.entries(data)) {
    checkField(config.flattenedFields, name, value);
  }
  // security-allow payload-db: the one write of published fields that the Local API cannot express
  const { db } = req.payload;
  const slug = collection as CollectionSlug;
  const published = await db.findOne<{ id: number | string; _status?: unknown }>({
    collection: slug,
    where: { id: { equals: id } },
    req,
  });
  if (published?._status !== "published") {
    return false;
  }
  await db.updateOne({ collection: slug, id, data: { ...published, ...data }, req });
  return true;
};
