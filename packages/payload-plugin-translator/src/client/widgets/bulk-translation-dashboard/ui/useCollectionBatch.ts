"use client";

import { useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives";
import {
  type LiveKind,
  type LocaleChoice,
  type UnlinkedListsAnswer,
  batchOf,
  collectionEnqueue,
  failedLinesOf,
  liveKindsOf,
} from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import type { OpenTranslateGate } from "../model/TranslateGate.types";
import type { UnmatchedRead } from "../model/UnmatchedSummary.types";
import { unmatchedSummary } from "../model/unmatchedSummary";

type BatchSource = {
  collection: string;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  documents: readonly DocumentId[];
  unavailable: ReadonlySet<DocumentId>;
  list: ListTranslationState | undefined;
};

const NONE_KNOWN_LIVE: ReadonlyMap<DocumentId, LiveKind> = new Map();
const NONE_KNOWN_FAILED: ReadonlyMap<DocumentId, readonly string[]> = new Map();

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

  const live = list === undefined ? NONE_KNOWN_LIVE : liveKindsOf(list);
  const failed = list === undefined ? NONE_KNOWN_FAILED : failedLinesOf(list);
  const batch = batchOf(documents, unavailable, new Set(live.keys()));
  const candidates = locales.filter(({ code }) => code !== defaultLocale);
  const targets = candidates.map(({ code }) => code).filter((code) => !unticked.has(code));
  const unmatched: UnmatchedRead =
    list === undefined
      ? { state: "unread" }
      : { state: "read", summary: unmatchedSummary({ documents: batch.queue, list, targets }) };
  const bodyFor = (gate: OpenTranslateGate, rebuild: boolean) => {
    const { asks } = unmatchedSummary(gate);
    return collectionEnqueue({
      collection,
      targets: gate.targets,
      documents: gate.documents,
      onlyBehind: abilities.staleness,
      rebuild,
      unlinkedListsAnswer: asks ? chosen : "skip",
    });
  };
  return {
    batch,
    live,
    failed,
    candidates,
    targets,
    unticked,
    unmatched,
    answer: chosen,
    setAnswer: setChosen,
    toggleLocale: (code: LocaleCode) => setUnticked((current) => toggled(current, code)),
    bodyFor,
  };
}
