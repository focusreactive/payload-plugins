import type { EnqueueDocumentRequest } from "../../../../types/wire/ActionBodies.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";

export type TranslationScope =
  | { kind: "whole"; answers: Readonly<ListAnswers> }
  | { kind: "leaves"; addresses: readonly LeafAddress[]; answers: Readonly<ListAnswers> }
  | { kind: "behind"; answers: Readonly<ListAnswers> }
  | { kind: "anew" };

export type ListAnswers = NonNullable<EnqueueDocumentRequest["unlinked_list_answers"]>;

export type ListAnswer = ListAnswers[string];
