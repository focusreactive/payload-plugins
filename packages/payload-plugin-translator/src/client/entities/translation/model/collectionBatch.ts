import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies.js";
import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import { hasLiveRun } from "./documentPanelStatus.js";
import type { CollectionSlug } from "./TranslationRepository.js";

type Batch = { queue: readonly DocumentId[]; skipped: readonly DocumentId[] };

export function liveDocumentsOf(state: ListTranslationState | undefined): ReadonlySet<DocumentId> {
  const live = (state?.docs ?? []).filter(({ locales }) => hasLiveRun(locales));
  return new Set(live.map(({ id }) => id));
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

const plural = (count: number, one: string, many: string) => {
  return `${count} ${count === 1 ? one : many}`;
};

export function batchSummary(documents: number, locales: number): string {
  if (documents === 0 || locales === 0) {
    return "Nothing will be queued — choose a document and a locale.";
  }
  const translations = documents * locales;
  return (
    `${plural(translations, "translation", "translations")} will be queued — ` +
    `${plural(documents, "document", "documents")} into ${plural(locales, "locale", "locales")}.`
  );
}

type UnlinkedListsAnswer = NonNullable<EnqueueListRequest["unlinked_lists"]>;

type CollectionEnqueue = {
  collection: CollectionSlug;
  targets: readonly LocaleCode[];
  documents: readonly DocumentId[];
  onlyBehind: boolean;
  rebuild?: boolean;
  unlinkedListsAnswer?: UnlinkedListsAnswer;
};

function scopeOf({
  onlyBehind,
  rebuild = false,
  unlinkedListsAnswer = "skip",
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
