import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import type { TranslateGate } from "./TranslateGate.types.js";

type TranslateScope = {
  targets: readonly LocaleCode[];
  documents: readonly DocumentId[];
  list: ListTranslationState | undefined;
  limit: number;
  adding: boolean;
  reading: boolean;
  unreadable: number;
};

const blocked = (reason: string): TranslateGate => {
  return { state: "blocked", reason };
};

const READING = "Reading the translations…";

export function translateGate({
  targets,
  documents,
  list,
  limit,
  adding,
  reading,
  unreadable,
}: TranslateScope): TranslateGate {
  if (adding) return blocked("Adding the documents the list shows…");
  if (reading) return blocked(READING);
  if (unreadable > 0)
    return blocked("The translations of some selected documents could not be read");
  const [document, ...moreDocuments] = documents;
  if (document === undefined)
    return blocked("Select a document that is not already being translated");
  if (list === undefined) return blocked(READING);
  const [target, ...moreTargets] = targets;
  if (target === undefined) return blocked("Tick a locale");
  if (documents.length > limit) return blocked(`Translate at most ${limit} documents at a time`);
  return {
    state: "open",
    documents: [document, ...moreDocuments],
    targets: [target, ...moreTargets],
    list,
  };
}
