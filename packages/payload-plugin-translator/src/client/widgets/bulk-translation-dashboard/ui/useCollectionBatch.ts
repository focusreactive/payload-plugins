"use client";

import { useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type LocaleChoice,
  batchOf,
  collectionEnqueue,
  liveDocumentsOf,
} from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";

import { FIRST_OPTIONS } from "./batchOptions.js";
import type { ChangeOptions } from "./CollectionPanel.types.js";

type BatchSource = {
  collection: string;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
  documents: readonly DocumentId[] | undefined;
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
  list,
}: BatchSource) {
  const { abilities } = useTranslateKitConfig();
  const [unticked, setUnticked] = useState<ReadonlySet<LocaleCode>>(new Set());
  const [removed, setRemoved] = useState<ReadonlySet<DocumentId>>(new Set());
  const [options, setOptions] = useState(FIRST_OPTIONS);
  const changeOptions: ChangeOptions = (change) => {
    setOptions((current) => ({ ...current, ...change }));
  };

  const batch = batchOf(documents ?? [], removed, liveDocumentsOf(list));
  const candidates = locales.filter(({ code }) => code !== defaultLocale);
  const targets = candidates.map(({ code }) => code).filter((code) => !unticked.has(code));
  return {
    batch,
    candidates,
    targets,
    unticked,
    removed,
    options,
    changeOptions,
    toggleLocale: (code: LocaleCode) => setUnticked((current) => toggled(current, code)),
    toggleDocument: (id: DocumentId) => setRemoved((current) => toggled(current, id)),
    body: collectionEnqueue({
      collection,
      targets,
      documents: batch.queue,
      onlyBehind: abilities.staleness && options.onlyBehind,
      rebuild: options.anew,
      unlinkedListsAnswer: options.unlinked,
    }),
  };
}
