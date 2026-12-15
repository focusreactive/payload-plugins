import type { CollectionSlug } from "payload";

import { chunksOf } from "../../shared/utils/chunksOf";
import type { ID } from "../task-runner/types";

import type { RunRecordStore } from "./RunRecordStore.interface";
import type { RunRows } from "./RunRecordReads.types";

const DOCUMENTS_PER_READ = 50;

async function readChunk(
  store: RunRecordStore,
  slug: CollectionSlug,
  ids: readonly ID[]
): Promise<RunRows> {
  const together = await store.findByDocuments(slug, ids);
  if (!together.truncated) return together;

  const apart = await Promise.all(ids.map((id) => store.findByDocuments(slug, [id])));
  return {
    rows: apart.flatMap((read) => read.rows),
    truncated: apart.some((read) => read.truncated),
  };
}

export async function runsOfDocuments(
  store: RunRecordStore,
  slug: CollectionSlug,
  ids: readonly ID[]
): Promise<RunRows> {
  const reads: RunRows[] = [];
  for (const chunk of chunksOf(ids, DOCUMENTS_PER_READ)) {
    reads.push(await readChunk(store, slug, chunk));
  }
  return {
    rows: reads.flatMap((read) => read.rows),
    truncated: reads.some((read) => read.truncated),
  };
}
