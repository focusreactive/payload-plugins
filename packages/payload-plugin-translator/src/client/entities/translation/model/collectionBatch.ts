import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies";
import type {
  ListDocumentState,
  ListTranslationState,
} from "../../../../types/wire/ListTranslationState";
import type { CollectionSlug, DocumentId, LocaleCode } from "../../../../types/wire/primitives";
import type { UnlinkedListsAnswer } from "./CollectionEnqueue.types";
import { hasLiveRun } from "./documentPanelStatus";
import { listChipOf } from "./listChip";

type Batch = { queue: readonly DocumentId[]; skipped: readonly DocumentId[] };

export type LiveKind = "translating" | "queued";

function liveKindOf(locales: ListDocumentState["locales"]): LiveKind {
  return locales.some(({ run }) => run?.status === "running") ? "translating" : "queued";
}

export function liveKindsOf(state: ListTranslationState): ReadonlyMap<DocumentId, LiveKind> {
  const live = state.docs.filter(({ locales }) => hasLiveRun(locales));
  return new Map(live.map(({ id, locales }) => [id, liveKindOf(locales)]));
}

function failedLinesOfDocument(locales: ListDocumentState["locales"]): string[] {
  return locales
    .map(listChipOf)
    .flatMap((chip) => (chip.kind === "failed" ? [`${chip.locale} — ${chip.message}`] : []));
}

export function failedLinesOf(
  state: ListTranslationState
): ReadonlyMap<DocumentId, readonly string[]> {
  const settled = state.docs.filter(({ locales }) => !hasLiveRun(locales));
  const failed = settled.map(({ id, locales }) => [id, failedLinesOfDocument(locales)] as const);
  return new Map(failed.filter(([, lines]) => lines.length > 0));
}

export function batchOf(
  selected: readonly DocumentId[],
  removed: ReadonlySet<DocumentId>,
  live: ReadonlySet<DocumentId>
): Batch {
  const kept = selected.filter((id) => !removed.has(id));
  return {
    queue: kept.filter((id) => !live.has(id)),
    skipped: kept.filter((id) => live.has(id)),
  };
}

type CollectionEnqueue = {
  collection: CollectionSlug;
  targets: readonly [LocaleCode, ...LocaleCode[]];
  documents: readonly [DocumentId, ...DocumentId[]];
  onlyBehind: boolean;
  rebuild: boolean;
  unlinkedListsAnswer: UnlinkedListsAnswer;
};

function scopeOf({
  onlyBehind,
  rebuild,
  unlinkedListsAnswer,
}: CollectionEnqueue): Pick<EnqueueListRequest, "filters" | "rebuild" | "unlinked_lists"> {
  if (rebuild) return { rebuild: true };
  return {
    ...(onlyBehind ? { filters: [{ kind: "rule", name: "stale" }] } : {}),
    ...(unlinkedListsAnswer === "skip" ? {} : { unlinked_lists: unlinkedListsAnswer }),
  };
}

export function collectionEnqueue(
  request: CollectionEnqueue
): Omit<EnqueueListRequest, "publish_on_translation"> {
  return {
    target_lng: [...request.targets],
    collection_slug: request.collection,
    collection_id: [...request.documents],
    ...scopeOf(request),
  };
}
