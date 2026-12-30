import { createHash } from "node:crypto";

import type { CollectionSlug, PayloadRequest } from "payload";

interface PostgresAdapter {
  name: string;
  sessions?: Record<string, { db: unknown }>;
  execute(options: { db: unknown; raw: string }): Promise<unknown>;
}

const postgresLockOf = (key: string) =>
  createHash("sha256").update(key).digest().readBigInt64BE(0).toString();

// Only Postgres needs it: SQLite has one writer at a time, and MongoDB refuses the later of two conflicting writes.
export const lockUntilCommit = async (req: PayloadRequest, key: string): Promise<void> => {
  const transactionID = await req.transactionID;
  // security-allow payload-db: takes a lock by a hashed name and touches no data
  const db = req.payload.db as unknown as PostgresAdapter;
  const session = transactionID && db.sessions?.[transactionID];
  if (db.name !== "postgres" || !session) return;
  await db.execute({
    db: session.db,
    raw: `select pg_advisory_xact_lock(${postgresLockOf(key)})`,
  });
};

// A write takes the row lock of the database; the Local API reads the document before it waits for that lock and would write back what it read.
export const lockDocument = async (
  req: PayloadRequest,
  { collection, id }: { collection: string; id: number | string }
): Promise<void> => {
  const slug = collection as CollectionSlug;
  if (req.payload.collections[slug]?.config.timestamps === false) return;
  // security-allow payload-db: touches only the date of a document that the calling plugin writes next
  const { db } = req.payload;
  await db.updateOne({
    collection: slug,
    id,
    data: { updatedAt: new Date().toISOString() },
    req,
    returning: false,
  });
};
