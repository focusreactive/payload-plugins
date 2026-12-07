import { ServerResponse } from "../../shared/index.js";
import { formatNumber } from "../../../core/kernel/utils/formatNumber.js";
import type {
  FieldTranslationNotice,
  FieldTranslationReason,
  FieldTranslationResult,
} from "../../../types/wire/field-translation.js";
import type { UnresolvedBecause } from "./ResolveFieldSubtree.types.js";
import type { UnpairedBecause } from "./PairedSourcePath.types.js";

const TRANSLATE_THE_DOCUMENT = "Translate the document from the panel instead.";

export const UNPAIRED: Readonly<Record<UnpairedBecause, string>> = {
  "no-link": `This block is not linked to a block of the original — it was added by hand or copied. ${TRANSLATE_THE_DOCUMENT}`,
  dangling: `The block of the original this one was translated from is gone. ${TRANSLATE_THE_DOCUMENT}`,
  claimed: `Another block is already linked to the same block of the original, so this one is a copy. ${TRANSLATE_THE_DOCUMENT}`,
  "type-differs": `This block is linked to a block of another type in the original. ${TRANSLATE_THE_DOCUMENT}`,
  unsaved: "Save the document first: this block isn't saved yet.",
};
/**
 * The message names where the limit lives, never promises the document run will translate this
 * field: a run that divides its work still cannot divide one unbroken value.
 */
const tooLongMessage = (characters: number, limit: number, divides: boolean): string => {
  const measured = `This field holds ${formatNumber(characters)} characters of text, more than the ${formatNumber(limit)} this endpoint translates in one request.`;
  return divides
    ? `${measured} The document run divides its work across several calls and is not held to this limit, so translate the whole document instead.`
    : `${measured} Split the text into blocks, or shorten the field.`;
};

export const noop = (
  level: FieldTranslationNotice["level"],
  reason: FieldTranslationReason,
  message: string
): FieldTranslationResult => {
  return {
    status: "noop",
    notice: { level, reason, message },
  };
};

export const UNRESOLVED: Readonly<Record<UnresolvedBecause, FieldTranslationResult>> = {
  "inside-blocks": noop(
    "info",
    "block-unresolved",
    "Couldn't resolve the block for this field in the source document"
  ),
  "not-localized": noop(
    "warning",
    "not-localized",
    "This field is not marked localized itself, so the translator leaves it alone — set `localized: true` on the field to translate it"
  ),
  "stored-once": noop(
    "warning",
    "stored-once",
    "Payload stores this field once for every locale, because the same block or field object is also used under a localized field, so translating it would replace the text in every locale — give each use its own object to translate it"
  ),
  "not-translatable": noop("info", "not-translatable", "Nothing to translate in this field"),
  excluded: noop("info", "excluded", "This field is excluded from translation"),
};

export const refusalOfLength = (
  characters: number,
  limit: number,
  divides: boolean
): Response | undefined => {
  if (characters > limit) {
    return ServerResponse.success(
      noop("warning", "too-long", tooLongMessage(characters, limit, divides))
    );
  }
  return undefined;
};
