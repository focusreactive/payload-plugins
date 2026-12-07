import type { CollectionSlug, PayloadRequest, Where } from "payload";

import type { CollectionOperation, PluginDescriptor } from "./descriptor";

export type Row = Record<string, unknown>;

const assertOwnedAndLocked = (
  owner: PluginDescriptor | undefined,
  collection: string,
  operation: CollectionOperation
) => {
  if (!owner) {
    throw new TypeError(
      `[guard] row writes need the system of a guarded plugin (the handler's or hook's system, or guard.system); system(req, reason, slugs) cannot write rows of "${collection}"`
    );
  }
  if (!owner.locked.collections[collection]?.includes(operation)) {
    throw new TypeError(
      `[guard] row writes are only for a collection the plugin "${owner.name}" owns and locks "${operation}"; "${collection}" is not one`
    );
  }
};

// The rows of a collection only its plugin writes, written through the adapter: no hooks, validation, versions or access, so an append-only store stays append-only and a compare-and-set stays one statement.
const adapterOf = (req: PayloadRequest) => {
  // security-allow payload-db: the guard's row writes, limited to collections the calling plugin owns and locks
  const { db } = req.payload;
  return db;
};

export const insertRow = async (
  req: PayloadRequest,
  owner: PluginDescriptor | undefined,
  { collection, data }: { collection: string; data: Row }
): Promise<void> => {
  assertOwnedAndLocked(owner, collection, "create");
  await adapterOf(req).create({
    collection: collection as CollectionSlug,
    data,
    req,
    returning: false,
  });
};

export const updateRowIf = async (
  req: PayloadRequest,
  owner: PluginDescriptor | undefined,
  {
    collection,
    id,
    where,
    data,
  }: { collection: string; id: number | string; where?: Where; data: Row }
): Promise<Row | null> => {
  assertOwnedAndLocked(owner, collection, "update");
  const updated = await adapterOf(req).updateOne({
    collection: collection as CollectionSlug,
    where: where ? { and: [{ id: { equals: id } }, where] } : { id: { equals: id } },
    data,
    options: { atomic: true },
    req,
  });
  return (updated as Row | null) ?? null;
};

export const deleteRows = async (
  req: PayloadRequest,
  owner: PluginDescriptor | undefined,
  { collection, where }: { collection: string; where: Where }
): Promise<void> => {
  assertOwnedAndLocked(owner, collection, "delete");
  await adapterOf(req).deleteMany({ collection: collection as CollectionSlug, where, req });
};
