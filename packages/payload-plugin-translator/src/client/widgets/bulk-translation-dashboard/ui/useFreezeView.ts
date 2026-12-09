"use client";

import { useMutation, useMutationState } from "@tanstack/react-query";
import { useRef } from "react";

import type { ViewDocumentsQuery } from "../../../../types/wire/ViewDocuments.js";
import {
  useBulkSelectionContext,
  useBulkSelectionWrites,
} from "../../../entities/bulk-selection/index.js";
import { useCollectionDocumentsRepository } from "../../../entities/collection-documents/index.js";
import { useIsQueueingList } from "../../../entities/translation/index.js";
import { REQUEST_TIMEOUT_MS } from "../../../shared/api/createRequest.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import type { FreezeOutcome, FreezeRun } from "../model/FreezeRun.types.js";
import { freezeLine } from "../model/freezeLine.js";
import { isFreezeOutcome } from "../model/isFreezeOutcome.js";
import type { ListQueryIdentity } from "../model/tickChanges.types.js";

type FreezeStart = {
  view: ViewDocumentsQuery;
  totalDocs: number;
  pageCount: number;
  withdrawableBy: ListQueryIdentity | null;
};

type FreezeVariables = Omit<FreezeStart, "withdrawableBy"> & {
  userId: string | null;
  signal: AbortSignal;
};

type Token = { withdrawableBy: ListQueryIdentity | null; controller: AbortController };

const WITHDRAWN: FreezeOutcome = { kind: "withdrawn" };

export function useFreezeView(collection: string) {
  const repository = useCollectionDocumentsRepository();
  const { userId } = useBulkSelectionContext();
  const { add } = useBulkSelectionWrites(collection);
  const { maxDocumentsPerRequest } = useTranslateKitConfig();
  const queuing = useIsQueueingList();
  const latest = useRef({ userId, add, queuing });
  latest.current = { userId, add, queuing };
  const tokens = useRef<Token[]>([]);
  const mutationKey = ["bulk-freeze", userId, collection];

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: async (variables: FreezeVariables): Promise<FreezeOutcome> => {
      const { view, totalDocs, pageCount, signal } = variables;
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
      try {
        const read = await repository.matching({
          collection,
          query: view,
          signal: AbortSignal.any([signal, timeout.signal]),
        });
        if (signal.aborted) return WITHDRAWN;
        if (read.docs === null) return { kind: "too-many", total: read.total };
        if (latest.current.userId !== variables.userId) return WITHDRAWN;
        latest.current.add(read.docs);
        return { kind: "added", count: read.docs.length, total: read.total, listed: totalDocs };
      } catch {
        return signal.aborted ? WITHDRAWN : { kind: "failed", totalDocs, pageCount };
      } finally {
        clearTimeout(timer);
      }
    },
  });

  const runs = useMutationState({
    filters: { mutationKey },
    select: ({ state }): FreezeRun => ({
      pending: state.status === "pending",
      outcome: isFreezeOutcome(state.data) ? state.data : undefined,
      submittedAt: state.submittedAt,
    }),
  });

  return {
    pending: runs.some(({ pending }) => pending),
    queuing,
    line: freezeLine(runs, maxDocumentsPerRequest),
    start: ({ withdrawableBy, ...rest }: FreezeStart) => {
      if (latest.current.queuing) return;
      const controller = new AbortController();
      tokens.current.push({ withdrawableBy, controller });
      mutate({ ...rest, userId: latest.current.userId, signal: controller.signal });
    },
    withdraw: (by: ListQueryIdentity) => {
      for (const token of tokens.current) {
        if (token.withdrawableBy === by) token.controller.abort();
      }
      tokens.current = tokens.current.filter((token) => token.withdrawableBy !== by);
    },
  };
}

export type FreezeView = ReturnType<typeof useFreezeView>;
