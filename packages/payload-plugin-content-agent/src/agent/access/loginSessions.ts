import { isRecord } from "../../borders.js";
import type { Payload } from "../../borders.js";
import { mapDocsInResult } from "../mcpParse.js";

// Payload keeps the open logins of an account in this field, and shows a person their own ones.
const SESSIONS = "sessions";

/** Whether the documents of the collection hold the login sessions of an account. */
export const holdsSessions = (payload: Payload | undefined, slug: string | undefined): boolean =>
  !!slug && payload?.collections?.[slug]?.config?.auth?.useSessions === true;

/** The document without the login sessions: they are no content. */
export function withoutSessions<Doc>(doc: Doc): Doc {
  if (!isRecord(doc)) return doc;
  const { [SESSIONS]: _sessions, ...rest } = doc;

  // The versions of a document hold its fields one level deeper.
  return (
    isRecord(rest.version) ? { ...rest, version: withoutSessions(rest.version) } : rest
  ) as Doc;
}

/** The answer of a tool of the site, with each document in it without the login sessions. */
export const resultWithoutSessions = (result: unknown): unknown =>
  mapDocsInResult(result, withoutSessions);
