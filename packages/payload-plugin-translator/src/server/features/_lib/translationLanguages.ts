import type { BlockLike } from "../../../core/kernel/field-traversal/index";
import type { LanguageTable } from "../../../traversal/index";
import {
  type ReportUnknownEmbed,
  PAYLOAD_FIELDS_ID,
  payloadFieldsLanguage,
  payloadLexicalContent,
  payloadLexicalLanguage,
} from "../../../languages/index";

export function translationLanguages(
  embeds: readonly BlockLike[] = [],
  onUnknownEmbed?: ReportUnknownEmbed
): LanguageTable {
  return {
    languages: [
      payloadFieldsLanguage({
        crossings: [payloadLexicalContent()],
        blocks: embeds,
        onUnknownEmbed,
      }),
      payloadLexicalLanguage(),
    ],
    hostLanguageId: PAYLOAD_FIELDS_ID,
  };
}
