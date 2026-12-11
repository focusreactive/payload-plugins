import type { LeafAddress } from "../domain/content-projection/idPath.js";
import type { ListPolicy } from "../domain/row-pairing/index.js";
import type { DocumentAddress } from "../domain/document-address/index.js";
import type { LanguageCode, TranslationProvider } from "../domain/translation-providers/index.js";
import type { FieldLike } from "../kernel/field-traversal/index.js";
import type { RegisteredLanguage } from "../../traversal/index.js";
import type { CallPolicy } from "./model/index.js";

export type TranslateContentArgs = {
  schema: FieldLike[];
  sourceData: Record<string, unknown>;
  targetData?: Record<string, unknown>;
  sourceLng: LanguageCode;
  targetLng: LanguageCode;
  document: DocumentAddress;
  translationProvider: TranslationProvider;
  selection: readonly LeafAddress[];
  languages: readonly RegisteredLanguage[];
  hostLanguageId: string;
  lists: ListPolicy;
  callPolicy: CallPolicy;
};
