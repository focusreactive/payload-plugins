import { isDocId, type DocId, type PayloadDoc } from "../../../borders.js";
import { localOptions, storedId } from "../../access/personRequest.js";
import type { DocTarget } from "../documentIo.js";
import { collectionOf, globalOf, targetLabel, type IoContext } from "./context.js";
import { read } from "./read.js";
import { documentNotFoundError, unknownTargetError } from "../../toolErrors.js";

const HISTORY_LIMIT = 200;

export interface HistoryOptions {
  id?: DocId;
  locale?: string;
}

export interface HistoryResult {
  /** The saved versions, the oldest first. */
  versions?: PayloadDoc[];
  total?: number;
  error?: string;
}

/** The saved versions of one document or global. Payload keeps them; no MCP tool reads them. */
export async function history(
  io: IoContext,
  target: DocTarget,
  { id, locale }: HistoryOptions
): Promise<HistoryResult> {
  const entry = target.global ? globalOf(io, target.global) : collectionOf(io, target.collection);

  if (!entry) return { error: unknownTargetError(io.schema, target) };
  if (!entry.hasVersions)
    return {
      error: `${targetLabel(target)} keeps no versions, so it has no history to read. A developer turns versions on in the config of the site.`,
    };
  if (!io.local)
    return {
      error: `The history of ${targetLabel(target)} cannot be read in this run: versions are read through the Local API, and the agent has none here.`,
    };
  if (!target.global && !isDocId(id))
    return { error: `An id is required to read the history of ${targetLabel(target)}.` };
  // Payload has a rule of its own for versions, and many sites do not set it. The versions of a
  // document that the person cannot read stay closed.
  const { doc, error } = await read(io, target, { id, locale });

  if (error) return { error };
  if (!doc) return { error: documentNotFoundError(`Document ${id} in ${targetLabel(target)}`) };
  const shared = {
    sort: "createdAt",
    limit: HISTORY_LIMIT,
    depth: 0,
    ...localOptions(io.local),
    ...(locale ? { locale } : {}),
  };

  try {
    const { payload } = io.local;
    const readVersions = () => {
      if (target.global) {
        // security-allow local-api: the person can read it, localOptions keeps their rights
        return payload.findGlobalVersions({ slug: target.global, ...shared });
      }

      // security-allow local-api: the person can read it, localOptions keeps their rights
      return payload.findVersions({
        collection: target.collection ?? "",
        where: { parent: { equals: storedId(payload, target.collection, id) } },
        ...shared,
      });
    };
    const found = await readVersions();

    return { versions: found.docs as PayloadDoc[], total: found.totalDocs };
  } catch (err) {
    return { error: `${err instanceof Error ? err.message : String(err)}` };
  }
}
