import type { CorpusDocument } from "./Corpus.types";
import type { Answer, Verdicts } from "./Judgement.types";

export type SavedReply = {
  model: string;
  language: string;
  document: CorpusDocument["number"];
  verdicts: Verdicts;
  answer: Answer;
};
