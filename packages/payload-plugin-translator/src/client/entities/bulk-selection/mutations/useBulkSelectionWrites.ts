import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";

import type { CollectionSlug, DocumentId } from "../../../../types/wire/primitives.js";
import { newestSubmitted } from "../../../shared/utils/newestSubmitted.js";
import { useBulkSelectionContext } from "../api/BulkSelectionContext.js";
import type { BulkSelectionRepository } from "../model/BulkSelectionRepository.interface.js";
import type { SelectionEntry } from "../model/SelectionEntry.types.js";
import { bulkSelectionKeys } from "../queries/bulkSelectionKeys.js";

type Write =
  | { kind: "add"; entries: readonly SelectionEntry[] }
  | { kind: "remove"; ids: readonly DocumentId[] }
  | { kind: "clear" };

function apply(
  repository: BulkSelectionRepository,
  collection: CollectionSlug,
  write: Write
): readonly SelectionEntry[] {
  switch (write.kind) {
    case "add":
      return repository.add(collection, write.entries);
    case "remove":
      return repository.remove(collection, write.ids);
    case "clear":
      return repository.clear(collection);
  }
}

export function useBulkSelectionWrites(collection: CollectionSlug) {
  const { repository, userId } = useBulkSelectionContext();
  const queryClient = useQueryClient();
  const key = bulkSelectionKeys.of(userId, collection);
  const scopeId = bulkSelectionKeys.scope(userId, collection);

  const { mutate } = useMutation({
    scope: { id: scopeId },
    mutationFn: async (write: Write) => apply(repository, collection, write),
    onSuccess: (entries) => queryClient.setQueryData(key, entries),
  });

  const writes = useMutationState({
    filters: { predicate: ({ options }) => options.scope?.id === scopeId },
    select: ({ state }) => ({ error: state.error, submittedAt: state.submittedAt }),
  });
  const latest = newestSubmitted(writes);

  return {
    add: (entries: readonly SelectionEntry[]) => mutate({ kind: "add", entries }),
    remove: (ids: readonly DocumentId[]) => mutate({ kind: "remove", ids }),
    clear: () => mutate({ kind: "clear" }),
    latestWriteRefusal: latest?.error ?? null,
  };
}
