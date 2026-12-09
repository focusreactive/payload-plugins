import { z } from "zod";
import {
  MAX_DOC_ID_LENGTH,
  MAX_KEYPHRASE_LENGTH,
  MAX_KEYPHRASES,
  MAX_LOCALE_LENGTH,
  MAX_SYNONYM_LENGTH,
  MAX_SYNONYMS,
} from "../../constants";

export const collectionParameter = (slugs: readonly string[]) =>
  z.enum(slugs as [string, ...string[]]);

export const docIdParameter = z.union([z.string().min(1).max(MAX_DOC_ID_LENGTH), z.number()]);

export const localeParameter = z.string().max(MAX_LOCALE_LENGTH).optional();

export const keyphrasesParameter = z
  .array(
    z.object({
      text: z.string().max(MAX_KEYPHRASE_LENGTH),
      synonyms: z.array(z.string().max(MAX_SYNONYM_LENGTH)).max(MAX_SYNONYMS).optional(),
    })
  )
  .max(MAX_KEYPHRASES);
