import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies.js";
import type {
  ListDocumentState,
  ListTranslationState,
} from "../../../../types/wire/ListTranslationState.js";
import type { CollectionSlug, DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import type { UnlinkedListsAnswer } from "./CollectionEnqueue.types.js";
import { hasLiveRun } from "./documentPanelStatus.js";

type Batch = { queue: readonly DocumentId[]; skipped: readonly DocumentId[] };

export type LiveKind = "translating" | "queued";

function liveKindOf(locales: ListDocumentState["locales"]): LiveKind {
  return locales.some(({ run }) => run?.status === "running") ? "translating" : "queued";
}

export function liveKindsOf(
  state: ListTranslationState | undefined
): ReadonlyMap<DocumentId, LiveKind> {
  const live = (state?.docs ?? []).filter(({ locales }) => hasLiveRun(locales));
  return new Map(live.map(({ id, locales }) => [id, liveKindOf(locales)]));
}

export function liveDocumentsOf(state: ListTranslationState | undefined): ReadonlySet<DocumentId> {
  return new Set(liveKindsOf(state).keys());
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
  targets: readonly LocaleCode[];
  documents: readonly DocumentId[];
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
): Omit<EnqueueListRequest, "publish_on_translation"> | null {
  const [first, ...rest] = request.documents;
  if (first === undefined || request.targets.length === 0) return null;
  return {
    target_lng: [...request.targets],
    collection_slug: request.collection,
    collection_id: [first, ...rest],
    ...scopeOf(request),
  };
}
