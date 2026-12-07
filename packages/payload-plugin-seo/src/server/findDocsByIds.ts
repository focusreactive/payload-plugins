import type { Caller } from "@focus-reactive/payload-plugin-guard";
import type { SelectType, Where } from "payload";
import { MAX_IDS_PER_QUERY } from "../constants";

export type FoundDoc = Record<string, unknown> & { id: string | number };

interface FindDocsByIdsOptions {
  collection: string;
  ids: string[];
  depth?: number;
  locale?: string;
  select?: SelectType;
  where?: Where;
}

function hasId(doc: Record<string, unknown>): doc is FoundDoc {
  return typeof doc.id === "string" || typeof doc.id === "number";
}

function chunksOf(ids: string[]): string[][] {
  const chunks: string[][] = [];

  for (let start = 0; start < ids.length; start += MAX_IDS_PER_QUERY) {
    chunks.push(ids.slice(start, start + MAX_IDS_PER_QUERY));
  }

  return chunks;
}

export async function findDocsByIds(
  caller: Caller,
  { collection, ids, depth = 0, locale, select, where }: FindDocsByIdsOptions
): Promise<FoundDoc[]> {
  const pages = await Promise.all(
    chunksOf([...new Set(ids)]).map(async (chunk) => {
      const byIds: Where = { id: { in: chunk } };
      const { docs } = await caller.find({
        collection,
        where: where ? { and: [byIds, where] } : byIds,
        depth,
        pagination: false,
        locale,
        select,
      });

      return docs as Record<string, unknown>[];
    })
  );

  return pages.flat().filter(hasId);
}
