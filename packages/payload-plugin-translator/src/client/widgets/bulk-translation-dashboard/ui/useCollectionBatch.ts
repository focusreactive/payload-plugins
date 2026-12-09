"use client";

import { useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type LocaleChoice,
  type UnlinkedListsAnswer,
  batchOf,
  collectionEnqueue,
  liveKindsOf,
} from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { unmatchedSummary } from "../model/unmatchedSummary.js";

type BatchSource = {
  collection: string;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  documents: readonly DocumentId[];
  unavailable: ReadonlySet<DocumentId>;
  list: ListTranslationState | undefined;
};

const toggled = <Item>(set: ReadonlySet<Item>, item: Item): Set<Item> => {
  const next = new Set(set);
  if (next.has(item)) next.delete(item);
  else next.add(item);
  return next;
};

export function useCollectionBatch({
  collection,
  locales,
  defaultLocale,
  documents,
  unavailable,
  list,
}: BatchSource) {
  const { abilities } = useTranslateKitConfig();
  const [unticked, setUnticked] = useState<ReadonlySet<LocaleCode>>(new Set());
  const [chosen, setChosen] = useState<UnlinkedListsAnswer>("skip");

  const live = liveKindsOf(list);
  const batch = batchOf(documents, unavailable, new Set(live.keys()));
  const candidates = locales.filter(({ code }) => code !== defaultLocale);
  const targets = candidates.map(({ code }) => code).filter((code) => !unticked.has(code));
  const unmatched = unmatchedSummary({ documents: batch.queue, list, targets });
  const enqueue = (rebuild: boolean) =>
    collectionEnqueue({
      collection,
      targets,
      documents: batch.queue,
      onlyBehind: abilities.staleness,
      rebuild,
      unlinkedListsAnswer: unmatched.asks ? chosen : "skip",
    });
  return {
    batch,
    live,
    candidates,
    targets,
    unticked,
    unmatched,
    answer: chosen,
    setAnswer: setChosen,
    toggleLocale: (code: LocaleCode) => setUnticked((current) => toggled(current, code)),
    body: enqueue(false),
    rebuildBody: enqueue(true),
  };
}
