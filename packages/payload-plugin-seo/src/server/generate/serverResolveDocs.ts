import type { Caller } from "@focus-reactive/payload-plugin-guard";
import type { DocQuery, DocStore } from "../../types/config";
import { docTargetKey } from "../../keyphrases/docTarget";
import { findDocsByIds } from "../findDocsByIds";

type Doc = Record<string, unknown>;

async function runQuery(
  caller: Caller,
  query: DocQuery,
  locale: string | undefined
): Promise<Array<[string, Doc]>> {
  const docs = await findDocsByIds(caller, {
    collection: query.collection,
    ids: query.ids.map(String),
    depth: query.depth ?? 0,
    locale,
    select: query.select ? Object.fromEntries(query.select.map((f) => [f, true])) : undefined,
  });

  return docs.map((d) => [docTargetKey(query.collection, d.id), d]);
}

export function createServerResolveDocs(
  caller: Caller,
  locale: string | undefined
): (queries: DocQuery[]) => Promise<DocStore> {
  return async function resolveDocs(queries: DocQuery[]): Promise<DocStore> {
    const store = new Map<string, Doc>();
    const results = await Promise.all(queries.map((q) => runQuery(caller, q, locale)));

    for (const entries of results) for (const [k, doc] of entries) store.set(k, doc);

    return {
      get: (collection, id) => store.get(docTargetKey(collection, id)),
    };
  };
}
