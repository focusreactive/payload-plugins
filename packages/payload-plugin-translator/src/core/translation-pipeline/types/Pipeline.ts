import type { LeafAddress } from "../../domain/content-projection/idPath.js";
import type { IdPath } from "../../domain/content-projection/idPath.js";
import type { FieldLike } from "../../kernel/field-traversal/index.js";
import type { RegisteredLanguage } from "../../../traversal/index.js";
import type { DocumentRef, ValueFailureCode } from "../../domain/translation-providers/index.js";
import type { AnsweredSegment } from "../../kernel/lexical/checkSegments.js";

export type PipelineConfig = {
  schema: FieldLike[];
  sourceData: Record<string, unknown>;
  targetData: Record<string, unknown>;
  sourceLng: string;
  targetLng: string;
  document: DocumentRef;
  selection: readonly LeafAddress[];
  languages: readonly RegisteredLanguage[];
  readonly hostLanguageId: string;
};

/**
 * `too-long` is this package's own: no provider reports it, because such a value is never sent.
 * It stays off the published `TranslationFailureCode`, which is a provider's vocabulary.
 */
export type LeafFailureCode = ValueFailureCode | "not-answered" | "too-long";

export type LeafFailure = { code: LeafFailureCode; message?: string };

export type SettledAnswer =
  | { kind: "text"; text: string }
  | { kind: "segments"; segments: AnsweredSegment[] }
  | { kind: "failed"; failure: LeafFailure };

export type LeafOutcome =
  | { idPath: IdPath; answered: true }
  | { idPath: IdPath; answered: false; failures: readonly LeafFailure[] };

export type PipelineResult =
  | { sent: false }
  | {
      sent: true;
      translatedData: Record<string, unknown>;
      leaves: readonly LeafOutcome[];
    };
