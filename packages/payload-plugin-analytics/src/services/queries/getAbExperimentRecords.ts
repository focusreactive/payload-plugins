import type { CollectionSlug } from "payload";
import type { Lookup } from "../../types/lookup";

export const MAX_EXPERIMENTS = 200;

export interface AbExperimentRecord {
  manifestKey: string;
  parentDocId: string;
  parentCollection: string;
  locale: string | null;
  startedAt: string;
}

function toRecord(doc: Record<string, unknown>): AbExperimentRecord {
  return {
    manifestKey: String(doc.manifestKey ?? ""),
    parentDocId: String(doc.parentDocId ?? ""),
    parentCollection: String(doc.parentCollection ?? ""),
    locale: typeof doc.locale === "string" ? doc.locale : null,
    startedAt: String(doc.startedAt ?? ""),
  };
}

// Read as the caller: the project's policy for the A/B plugin's experiments collection decides
// which experiments a user sees here.
async function findRecords(
  experimentsSlug: string,
  { req, caller }: Lookup,
  options: { where?: Record<string, unknown>; limit: number }
): Promise<AbExperimentRecord[]> {
  if (!req.payload.collections[experimentsSlug as CollectionSlug]) return [];
  const { docs } = await caller.find({
    collection: experimentsSlug as CollectionSlug,
    depth: 0,
    ...options,
  } as never);

  return (docs as Array<Record<string, unknown>>).map(toRecord);
}

export function getAbExperimentRecords(
  experimentsSlug: string,
  lookup: Lookup
): Promise<AbExperimentRecord[]> {
  return findRecords(experimentsSlug, lookup, { limit: MAX_EXPERIMENTS });
}

export async function getAbExperimentRecordByKey(
  experimentsSlug: string,
  manifestKey: string,
  lookup: Lookup
): Promise<AbExperimentRecord | null> {
  const [record] = await findRecords(experimentsSlug, lookup, {
    where: { manifestKey: { equals: manifestKey } },
    limit: 1,
  });

  return record ?? null;
}
