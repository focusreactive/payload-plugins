import type { TranslateContentArgs } from "./TranslateContent.types.js";
import { TranslationPipeline } from "./TranslationPipeline.js";
import type { PipelineResult } from "./types/Pipeline.js";

type TranslatedContent = PipelineResult;

export async function translateContent({
  schema,
  sourceData,
  targetData = {},
  sourceLng,
  targetLng,
  document,
  translationProvider,
  selection,
  languages,
  hostLanguageId,
  lists,
  callPolicy,
}: TranslateContentArgs): Promise<TranslatedContent> {
  const pipeline = new TranslationPipeline({ translationProvider, callPolicy });

  return await pipeline.execute({
    schema,
    sourceData,
    targetData,
    sourceLng,
    targetLng,
    document,
    selection,
    languages,
    hostLanguageId,
    lists,
  });
}
