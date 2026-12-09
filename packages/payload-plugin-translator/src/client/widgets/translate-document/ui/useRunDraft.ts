import { useState } from "react";

import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type LocaleDraft,
  draftUnder,
  emptyDraft,
  runKeyOf,
  withLocale,
} from "../../../entities/translation/index.js";

export function useRunDraft(state: DocumentTranslationState | undefined) {
  const runKey = state ? runKeyOf(state.run) : null;
  const [stored, setStored] = useState(() => emptyDraft(runKey));
  const draft = draftUnder(stored, runKey);
  if (draft !== stored) setStored(draft);

  return {
    draft,
    clear: () => setStored(emptyDraft(runKey)),
    set: (locale: LocaleCode, entry: LocaleDraft) => {
      setStored((current) => withLocale(draftUnder(current, runKey), locale, entry));
    },
  };
}
