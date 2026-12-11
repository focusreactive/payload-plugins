import type { ViewDocumentsQuery } from "../../../../types/wire/ViewDocuments.js";

export function narrowedTo(
  query: ViewDocumentsQuery,
  ids: ReadonlySet<string>
): ViewDocumentsQuery {
  const among = { id: { in: [...ids] } };
  return { ...query, where: { and: query.where ? [query.where, among] : [among] } };
}
