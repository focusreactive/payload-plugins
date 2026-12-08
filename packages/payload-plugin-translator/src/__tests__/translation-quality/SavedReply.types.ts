import type { CorpusDocument } from "./Corpus.types.js";
import type { Answer, Verdicts } from "./Judgement.types.js";

export type SavedReply = {
  model: string;
  language: string;
  document: CorpusDocument["number"];
  verdicts: Verdicts;
  answer: Answer;
};
