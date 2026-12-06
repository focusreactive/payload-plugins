import { APIError } from "payload";

import { asTranslatorError } from "../../../translation-providers/shared/errors/index.js";
import type { LeafAddress } from "../../../core/domain/content-projection/idPath.js";
import type { ListPolicy } from "../../../core/domain/row-pairing/index.js";
import type { TranslationProvider } from "../../../core/domain/translation-providers/index.js";
import { translateContent } from "../../../core/translation-pipeline/index.js";
import type { LanguageTable } from "../../../traversal/index.js";
import type { Run } from "./run.js";
import type { ApprovedSource } from "./targetDocument.js";

export async function translateOrWrap(args: {
  run: Run;
  translationProvider: TranslationProvider;
  source: ApprovedSource;
  selection: readonly LeafAddress[];
  lists: ListPolicy;
  walk: LanguageTable;
  concurrency: number;
}): Promise<Awaited<ReturnType<typeof translateContent>>> {
  const { run, translationProvider, source, selection, lists, walk, concurrency } = args;

  try {
    return await translateContent({
      schema: run.schema,
      sourceData: source.sourceData,
      targetData: source.currentTarget,
      sourceLng: run.target.sourceLocale,
      targetLng: run.target.targetLocale,
      document: { collection: run.target.collection, id: run.target.documentId },
      translationProvider,
      selection,
      lists,
      ...walk,
      callPolicy: { mode: "split", concurrency },
    });
  } catch (error) {
    if (error instanceof APIError) throw error;
    throw asTranslatorError(error);
  }
}
