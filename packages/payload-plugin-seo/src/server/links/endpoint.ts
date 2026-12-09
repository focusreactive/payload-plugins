import { GuardError } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { getPluginConfig } from "../../config";
import {
  LINK_RESOLVE_BATCH_SIZE,
  LINK_SUGGESTIONS_PATH,
  MAX_LINK_REQUEST_BYTES,
  MAX_LINKED_DOCS,
  MAX_LINK_SUGGESTIONS,
  MAX_RESOLVED_LINK_CANDIDATES,
} from "../../constants";
import { siteOf, toPath } from "../../links/toPath";
import { docTargetKey } from "../../keyphrases/docTarget";
import { invalidRequest, readObject } from "../http";
import { readReadableDoc } from "../keyphrases/authorize";
import type { DocRef, KeyphraseScope, SeoGuard, SystemFor } from "../keyphrases/types";
import { byRelevance, findLinkCandidates, type LinkCandidate } from "./findLinkCandidates";
import { type LinkedHref, type LinkRequest, readLinkRequest } from "./request";
import type { LinkSuggestion } from "../../links/types";
import type { UsageDoc } from "../../keyphrases/usage";
import { resolveLinkTargets } from "./resolveLinkTargets";
import { resolveLinkedDocs } from "./resolveLinkedDocs";
import { findLinkSourcePages, type LinkSourceRow } from "./sourceRows";
import { takeLinkSuggestionsSlot } from "./throttle";
import { toLinkSources } from "./toLinkSources";

interface SuggestionSearch {
  req: PayloadRequest;
  candidates: LinkCandidate[];
  locale: string;
  linkedHrefs: LinkedHref[];
  sites: (string | null)[];
}

function isLinked(suggestion: LinkSuggestion, search: SuggestionSearch): boolean {
  const path = suggestion.url ? toPath(suggestion.url) : null;
  if (!suggestion.url || path === null) return false;

  const internalSites = new Set([...search.sites, siteOf(suggestion.url)]);

  return search.linkedHrefs.some(
    (href) => href.path === path && (href.site === null || internalSites.has(href.site))
  );
}

function internalSitesOf(req: PayloadRequest): (string | null)[] {
  const siteUrl = getPluginConfig().site?.baseUrl ?? "";

  return [siteOf(req.payload.config.serverURL ?? ""), siteOf(siteUrl), siteOf(req.origin ?? "")];
}

interface CollectedSuggestions {
  suggestions: LinkSuggestion[];
  linkedByHref: UsageDoc[];
}

const toUsageDoc = ({ collection, id, title }: LinkSuggestion): UsageDoc => ({
  collection,
  id,
  title,
});

async function collectSuggestions(search: SuggestionSearch): Promise<CollectedSuggestions> {
  const candidates = search.candidates.slice(0, MAX_RESOLVED_LINK_CANDIDATES);
  const found: LinkSuggestion[] = [];
  const linkedByHref: UsageDoc[] = [];
  let start = 0;
  let batchSize = LINK_RESOLVE_BATCH_SIZE;

  while (start < candidates.length && found.length < MAX_LINK_SUGGESTIONS) {
    const batch = candidates.slice(start, start + batchSize);
    const resolved = await resolveLinkTargets(search.req, batch, search.locale);

    for (const suggestion of resolved) {
      if (isLinked(suggestion, search)) linkedByHref.push(toUsageDoc(suggestion));
      else found.push(suggestion);
    }
    start += batchSize;
    batchSize *= 2;
  }

  return { suggestions: found.slice(0, MAX_LINK_SUGGESTIONS), linkedByHref };
}

function mergeLinked(...lists: UsageDoc[][]): UsageDoc[] {
  const byKey = new Map<string, UsageDoc>();

  for (const doc of lists.flat()) {
    const key = docTargetKey(doc.collection, doc.id);
    if (!byKey.has(key)) byKey.set(key, doc);
  }

  return [...byKey.values()].slice(0, MAX_LINKED_DOCS);
}

function unlinkedCandidates(
  text: string,
  linkedKeys: Set<string>,
  rows: LinkSourceRow[]
): LinkCandidate[] {
  return findLinkCandidates(text, toLinkSources(rows)).filter(
    (candidate) => !linkedKeys.has(docTargetKey(candidate.collection, candidate.docId))
  );
}

async function findUnlinkedCandidates(
  system: SystemFor,
  ref: DocRef,
  collections: string[],
  request: LinkRequest
): Promise<LinkCandidate[]> {
  const linkedKeys = new Set(
    request.linkedDocs.map(({ collection, docId }) => docTargetKey(collection, docId))
  );
  const candidates: LinkCandidate[] = [];

  for await (const rows of findLinkSourcePages(system, ref, collections)) {
    candidates.push(...unlinkedCandidates(request.text, linkedKeys, rows));
  }

  return candidates.sort(byRelevance);
}

function readLinkInput(raw: unknown, collections: string[]) {
  const body = readObject(raw);

  return { body, request: readLinkRequest(body, collections) ?? invalidRequest() };
}

export function registerLinkSuggestionsEndpoint(guard: SeoGuard, scope: KeyphraseScope): void {
  guard.endpoint({
    kind: "panel",
    capability: "viewKeyphrases",
    method: "post",
    path: LINK_SUGGESTIONS_PATH,
    maxBodyBytes: MAX_LINK_REQUEST_BYTES,
    input: (raw) => readLinkInput(raw, scope.collections),
    handler: async ({ input: { body, request }, req, caller, system, principal }) => {
      if (!takeLinkSuggestionsSlot(principal.user)) {
        throw new GuardError(429, "Too many link suggestion requests; try again in a minute");
      }
      const ref = await readReadableDoc({ req, caller, guard, scope }, body);
      const [candidates, linked] = await Promise.all([
        findUnlinkedCandidates(system, ref, scope.collections, request),
        resolveLinkedDocs(req, request.linkedDocs, ref.locale),
      ]);
      const { suggestions, linkedByHref } = await collectSuggestions({
        req,
        candidates,
        locale: ref.locale,
        linkedHrefs: request.linkedHrefs,
        sites: internalSitesOf(req),
      });

      return { suggestions, linked: mergeLinked(linked, linkedByHref) };
    },
  });
}
