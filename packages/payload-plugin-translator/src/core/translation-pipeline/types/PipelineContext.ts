import type { ListPolicy } from "../../domain/row-pairing/index";
import type { IdPath, LeafAddress } from "../../domain/content-projection/idPath";
import type { DocumentAddress } from "../../domain/document-address/index";
import type { TranslatableValue } from "../../domain/translation-providers/index";
import type { FieldLike } from "../../kernel/field-traversal/index";
import type { CollectedContent, RegisteredLanguage } from "../../../traversal/index";
import type { SettledAnswer } from "./Pipeline";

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
