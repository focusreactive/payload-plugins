import type { ListPolicy } from "../../domain/row-pairing/index";
import type { LeafAddress, IdPath } from "../../domain/content-projection/idPath";
import type { FieldLike } from "../../kernel/field-traversal/index";
import type { RegisteredLanguage } from "../../../traversal/index";
import type { DocumentAddress } from "../../domain/document-address/index";
import type { ValueFailureCode } from "../../domain/translation-providers/index";
import type { AnsweredSegment } from "../../kernel/lexical/checkSegments";

export type PipelineConfig = {
  schema: FieldLike[];
  sourceData: Record<string, unknown>;
  targetData: Record<string, unknown>;
  sourceLng: string;
  targetLng: string;
  document: DocumentAddress;
  selection: readonly LeafAddress[];
  languages: readonly RegisteredLanguage[];
  readonly hostLanguageId: string;
  lists: ListPolicy;
};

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
