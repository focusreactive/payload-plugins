import { plural } from "../../../shared/lib/text/plural.js";
import type { CollectionLabels, CollectionWords } from "./CollectionWords.types.js";

const ACRONYM = /[A-Z]{2}/u;

function inSentence(label: string | null, fallback: string): string {
  if (label === null || label === "") return fallback;
  return ACRONYM.test(label) ? label : label.toLowerCase();
}

export function collectionWords({
  singular,
  plural: pluralLabel,
}: CollectionLabels): CollectionWords {
  const one = inSentence(singular, "document");
  const many = inSentence(pluralLabel, "documents");
  return {
    heading: `Translate ${many}`,
    countedHeading: (count) => `Translate ${plural(count, one, many)}`,
    counted: (count) => plural(count, one, many),
    plural: many,
  };
}
