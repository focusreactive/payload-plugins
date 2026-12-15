import type { FieldFingerprints } from "../../../core/domain/content-projection/computeFieldFingerprints";
import { type ProvenanceReceipt, leafVerdicts } from "../../../core/domain/provenance/index";
import type { ContentState } from "../../../types/wire/DocumentTranslationState";

type LocaleContentQuestion = {
  holdsContent: boolean;
  keepsRecords: boolean;
  receipt: ProvenanceReceipt | undefined;
  original: FieldFingerprints;
};

export function localeContentOf(question: LocaleContentQuestion): ContentState {
  if (!question.holdsContent) return { kind: "empty" };
  if (!question.keepsRecords) return { kind: "filled" };

  const { receipt } = question;
  if (receipt === undefined) return { kind: "untracked" };

  return {
    kind: "tracked",
    verdicts: leafVerdicts(receipt.sourceFingerprint ?? {}, question.original),
    translatedAt: receipt.translatedAt,
    sourceLocale: receipt.sourceLocale,
  };
}
