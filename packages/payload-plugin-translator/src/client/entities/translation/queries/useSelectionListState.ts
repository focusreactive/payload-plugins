import { useQueries } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import {
  MOST_IDS_A_PAGE_MAY_ASK_ABOUT,
  type ListTranslationState,
} from "../../../../types/wire/ListTranslationState";
import type { CollectionSlug, DocumentId } from "../../../../types/wire/primitives";
import { chunksOf } from "../../../shared/utils/chunksOf";
import { useTranslationRepository } from "../api/TranslationRepositoryContext";
import { pollWhileRunning } from "./polling";
import { translationKeys } from "./translationKeys";

/**
 * `state` and `answeredIds` cover only the chunks that answered; an answered id missing from `state` is unknown to the server.
 * `failedIdCount` counts the ids of chunks that failed before any answer.
 */
type SelectionListState = {
  state: ListTranslationState | undefined;
  answeredIds: ReadonlySet<DocumentId>;
  pending: boolean;
  failedIdCount: number;
  retry: () => void;
};

type Answered = { docs: ListTranslationState["docs"]; ids: ReadonlySet<DocumentId> };

export function useSelectionListState(
  collection: CollectionSlug,
  ids: readonly DocumentId[],
  countUnmatched: boolean
): SelectionListState {
  const repository = useTranslationRepository();
  const lastAnswered = useRef<Answered>({ docs: [], ids: new Set() });
  const chunks = chunksOf(ids, MOST_IDS_A_PAGE_MAY_ASK_ABOUT);
  const reads = useQueries({
    queries: chunks.map((chunk) => ({
      queryKey: (countUnmatched ? translationKeys.listCounted : translationKeys.list)(
        collection,
        chunk.join(",")
      ),
      queryFn: () => repository.getListState({ collection, ids: chunk, countUnmatched }),
      refetchInterval: ({ state }: { state: { data: ListTranslationState | undefined } }) =>
        pollWhileRunning(state.data?.docs.flatMap(({ locales }) => locales) ?? []),
      refetchOnWindowFocus: "always" as const,
    })),
  });

  const pairs = chunks.flatMap((chunk, index) => {
    const read = reads[index];
    return read ? [{ chunk, read }] : [];
  });
  const answers = pairs.map(({ chunk, read }) => {
    if (read.data) return { answered: chunk, docs: read.data.docs, complete: true };
    const kept = chunk.filter((id) => lastAnswered.current.ids.has(id));
    return {
      answered: kept,
      docs: lastAnswered.current.docs.filter(({ id }) => kept.includes(id)),
      complete: kept.length === chunk.length,
    };
  });
  const answeredIds = new Set(answers.flatMap(({ answered }) => answered));
  const docs = answers.flatMap((answer) => answer.docs);

  useEffect(() => {
    if (reads.every(({ data }) => data !== undefined)) {
      lastAnswered.current = { docs, ids: answeredIds };
    }
  });

  return {
    state: answeredIds.size > 0 ? { collection, docs } : undefined,
    answeredIds,
    pending: pairs.some(({ read }, index) => read.isPending && !answers[index]?.complete),
    failedIdCount: pairs.reduce(
      (count, { chunk, read }, index) =>
        count +
        (read.isError && !read.data ? chunk.length - (answers[index]?.answered.length ?? 0) : 0),
      0
    ),
    retry: () => {
      for (const read of reads) {
        if (read.isError) void read.refetch();
      }
    },
  };
}
