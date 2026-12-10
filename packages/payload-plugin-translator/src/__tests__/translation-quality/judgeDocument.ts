import { DEFAULT_LIST_POLICY } from "../../core/domain/row-pairing/index.js";
import { translateContent } from "../../core/translation-pipeline/translateContent.js";
import type { LeafOutcome } from "../../core/translation-pipeline/types/index.js";
import { translationLanguages } from "../../server/features/_lib/translationLanguages.js";
import {
  type AskModel,
  createTranslationProvider,
} from "../../translation-providers/shared/AskModel.provider.js";
import { everySelectableAddress } from "../translation-path/fixtures/selection.js";
import { CORPUS_SCHEMA, PLAIN_FIELD } from "./corpus.js";
import type { CorpusDocument } from "./Corpus.types.js";
import type { Answer, Judgement, Verdicts } from "./Judgement.types.js";
import { keepsMarkTokens, marksReordered } from "./marks.js";
import { messageChain } from "./messageChain.js";

type Exchange = { sent?: string; reply?: string };

const recording = (ask: AskModel, exchange: Exchange): AskModel => {
  return async (request) => {
    exchange.sent = request.userContent;
    exchange.reply = await ask(request);
    return exchange.reply;
  };
};

const translate = (document: CorpusDocument, targetLng: string, askModel: AskModel) => {
  return translateContent({
    schema: CORPUS_SCHEMA,
    sourceData: document.data,
    sourceLng: "en",
    targetLng,
    document: {
      kind: "collection",
      collection: "translation-quality",
      id: String(document.number),
    },
    translationProvider: createTranslationProvider({ askModel }),
    selection: everySelectableAddress(document.data, CORPUS_SCHEMA),
    ...translationLanguages(),
    lists: DEFAULT_LIST_POLICY,
    callPolicy: { mode: "single" },
  });
};

const verdictsOf = (leaves: readonly LeafOutcome[]): Verdicts => {
  return Object.fromEntries(
    leaves.map((leaf) => [
      String(leaf.idPath),
      leaf.answered ? [] : leaf.failures.map((failure) => failure.code),
    ])
  );
};

const plainUntouched = (
  document: CorpusDocument,
  verdicts: Verdicts,
  translated: Record<string, unknown>
): boolean => {
  const source = document.data[PLAIN_FIELD];
  const answer = translated[PLAIN_FIELD];
  if (verdicts[PLAIN_FIELD]?.length !== 0) return false;
  return (
    typeof source === "string" && typeof answer === "string" && keepsMarkTokens(source, answer)
  );
};

const whatCameBack = (thrown: unknown, reply: string | undefined): Answer => {
  if (reply !== undefined) return { kind: "reply", text: reply };
  return { kind: "error", message: messageChain(thrown) };
};

const callFailed = (document: CorpusDocument, answer: Answer): Judgement => {
  const fields = Object.keys(document.data);
  return {
    verdicts: Object.fromEntries(fields.map((field) => [field, ["call-failed"]])),
    plainUntouched: false,
    marksReordered: false,
    answer,
  };
};

export async function judgeDocument(
  document: CorpusDocument,
  targetLng: string,
  ask: AskModel
): Promise<Judgement> {
  const exchange: Exchange = {};
  let result: Awaited<ReturnType<typeof translate>>;
  try {
    result = await translate(document, targetLng, recording(ask, exchange));
  } catch (thrown) {
    return callFailed(document, whatCameBack(thrown, exchange.reply));
  }
  if (!result.sent || exchange.sent === undefined || exchange.reply === undefined) {
    throw new Error(`corpus document ${document.number} sent nothing`);
  }

  const verdicts = verdictsOf(result.leaves);
  return {
    verdicts,
    plainUntouched: plainUntouched(document, verdicts, result.translatedData),
    marksReordered: marksReordered(exchange.sent, exchange.reply),
    answer: { kind: "reply", text: exchange.reply },
  };
}
