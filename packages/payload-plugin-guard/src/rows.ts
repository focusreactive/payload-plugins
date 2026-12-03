import type { CollectionSlug, PayloadRequest, Where } from "payload";

import { type CollectionOperation, descriptorsOf } from "./descriptor";

export type Row = Record<string, unknown>;

const assertLocked = (req: PayloadRequest, collection: string, operation: CollectionOperation) => {
  const locked = descriptorsOf(req.payload.config).some((plugin) =>
    plugin.locked.collections[collection]?.includes(operation)
  );
  if (!locked) {
    throw new TypeError(
      `[guard] row writes are only for a collection a guarded plugin owns and locks "${operation}"; "${collection}" is not one`
    );
  }
};

// The rows of a collection only its plugin writes, written through the adapter: no hooks, validation, versions or access, so an append-only store stays append-only and a compare-and-set stays one statement.
const adapterOf = (req: PayloadRequest) => {
  // security-allow payload-db: the guard's row writes, limited to collections a guarded plugin owns and locks
  const { db } = req.payload;
  return db;
};

export const insertRow = async (
  req: PayloadRequest,
  { collection, data }: { collection: string; data: Row }
): Promise<void> => {
  assertLocked(req, collection, "create");
  await adapterOf(req).create({
    collection: collection as CollectionSlug,
    data,
    req,
    returning: false,
  });
};

export const updateRowIf = async (
  req: PayloadRequest,
  {
    collection,
    id,
    where,
    data,
  }: { collection: string; id: number | string; where?: Where; data: Row }
): Promise<Row | null> => {
  assertLocked(req, collection, "update");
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
  { collection, where }: { collection: string; where: Where }
): Promise<void> => {
  assertLocked(req, collection, "delete");
  await adapterOf(req).deleteMany({ collection: collection as CollectionSlug, where, req });
};
