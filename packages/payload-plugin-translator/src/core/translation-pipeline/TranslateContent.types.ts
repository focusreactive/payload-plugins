import type { LeafAddress } from "../domain/content-projection/idPath";
import type { ListPolicy } from "../domain/row-pairing/index";
import type { DocumentAddress } from "../domain/document-address/index";
import type { LanguageCode, TranslationProvider } from "../domain/translation-providers/index";
import type { FieldLike } from "../kernel/field-traversal/index";
import type { RegisteredLanguage } from "../../traversal/index";
import type { CallPolicy } from "./model/index";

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
