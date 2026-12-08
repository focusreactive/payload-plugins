import type { paragraph } from "../translation-path/fixtures/lexical.js";

type LexicalParagraph = ReturnType<typeof paragraph>;

export type Sentence = { lead: string; focus: string; tail: string };

export type Shape = (sentence: Sentence) => LexicalParagraph;

export type CorpusDocument = { number: number; data: Record<string, unknown> };
