import type { ListPolicy } from "../../domain/row-pairing/index.js";
import type { IdPath, LeafAddress } from "../../domain/content-projection/idPath.js";
import type { DocumentAddress } from "../../domain/document-address/index.js";
import type { TranslatableValue } from "../../domain/translation-providers/index.js";
import type { FieldLike } from "../../kernel/field-traversal/index.js";
import type { CollectedContent, RegisteredLanguage } from "../../../traversal/index.js";
import type { SettledAnswer } from "./Pipeline.js";

export type PipelineContext = {
  readonly schema: FieldLike[];
  readonly sourceData: Record<string, unknown>;
  readonly targetData: Record<string, unknown>;
  readonly sourceLng: string;
  readonly targetLng: string;
  readonly document: DocumentAddress;
  readonly selection: readonly LeafAddress[];
  readonly languages: readonly RegisteredLanguage[];
  readonly hostLanguageId: string;
  readonly lists: ListPolicy;

  reconciled?: { data: Record<string, unknown>; origin: Record<string, unknown> };
  widened?: Widening;
  collected?: CollectedContent;
  sentAddresses?: readonly IdPath[];
  textMap?: Record<number, TranslatableValue>;
  answers?: Record<number, SettledAnswer>;
};

export type Widening = {
  readonly everything: boolean;
  readonly subtrees: readonly IdPath[];
};

export interface PipelineStage {
  execute(ctx: PipelineContext): PipelineContext | Promise<PipelineContext>;
}
