import { useState } from "react";

import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type LocalePick,
  draftUnder,
  emptyDraft,
  runKeyOf,
  withPickTicked,
  withTick,
} from "../../../entities/translation/index.js";

export function useRunDraft(state: DocumentTranslationState | undefined) {
  const runKey = state ? runKeyOf(state.run) : null;
  const [stored, setStored] = useState(() => emptyDraft(runKey));
  const draft = draftUnder(stored, runKey);
  if (draft !== stored) setStored(draft);

  return {
    draft,
    clear: () => setStored(emptyDraft(runKey)),
    tick: (locale: LocaleCode, ticked: boolean, defaultTicked: boolean) => {
      setStored((current) =>
        withTick(draftUnder(current, runKey), { locale, ticked, defaultTicked })
      );
    },
    pick: (locale: LocaleCode, pick: LocalePick, defaultTicked: boolean) => {
      setStored((current) =>
        withPickTicked(draftUnder(current, runKey), { locale, pick, defaultTicked })
      );
    },
  };
}
