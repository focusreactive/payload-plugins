import type { Field } from "payload";
import { richText } from "../translation-path/fixtures/lexical.js";
import type { CorpusDocument } from "./Corpus.types.js";
import { PLAIN_VALUES, SENTENCES } from "./sentences.js";
import { SHAPES } from "./shapes.js";

const PARAGRAPHS_PER_DOCUMENT = (SENTENCES.length * SHAPES.length) / PLAIN_VALUES.length;

export const PLAIN_FIELD = "text";

export const PARAGRAPH_FIELDS: readonly string[] = Array.from(
  { length: PARAGRAPHS_PER_DOCUMENT },
  (_, at) => `p${at + 1}`
);

export const CORPUS_SCHEMA: Field[] = [
  ...PARAGRAPH_FIELDS.map((name): Field => ({ name, type: "richText", localized: true })),
  { name: PLAIN_FIELD, type: "text", localized: true },
];

const paragraphAt = (index: number): unknown => {
  const sentence = SENTENCES[Math.floor(index / SHAPES.length)];
  const shape = SHAPES[index % SHAPES.length];
  if (!sentence || !shape) throw new Error(`the corpus has no paragraph ${index}`);
  return richText([shape(sentence)]);
};

const documentFor = (plainValue: string, at: number): CorpusDocument => {
  const first = at * PARAGRAPHS_PER_DOCUMENT;
  const data: Record<string, unknown> = { [PLAIN_FIELD]: plainValue };
  for (const [offset, field] of PARAGRAPH_FIELDS.entries())
    data[field] = paragraphAt(first + offset);
  return { number: at + 1, data };
};

export const CORPUS: readonly CorpusDocument[] = PLAIN_VALUES.map(documentFor);
