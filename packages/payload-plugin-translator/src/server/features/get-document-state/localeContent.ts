import type { FieldFingerprints } from "../../../core/domain/content-projection/computeFieldFingerprints.js";
import type { ProvenanceReceipt } from "../../../core/domain/provenance/index.js";
import { leafVerdicts } from "../../../core/domain/provenance/index.js";
import type { ContentState } from "../../../types/wire/DocumentTranslationState.js";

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
