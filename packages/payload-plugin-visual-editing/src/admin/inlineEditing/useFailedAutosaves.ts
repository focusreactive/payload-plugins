import { useEffect, useRef } from "react";

import type { UnsavedRowOperation, UnsavedRowOperations } from "./unsavedRowOperations.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { VE_DOCUMENT_NOT_SAVED_TYPE } from "../../shared/protocol.js";
import { watchAutosaves } from "./autosaveResponses.js";

type TakeBack = (operations: readonly UnsavedRowOperation[]) => Promise<void>;

export function useFailedAutosaves(
  form: OpenDocumentForm,
  unsavedRows: UnsavedRowOperations,
  takeBack: TakeBack
): void {
  const latestTakeBack = useRef(takeBack);

  useEffect(() => {
    latestTakeBack.current = takeBack;
  });

  useEffect(() => {
    const unsavedAtTheStart: number[] = [];
    return watchAutosaves(window, {
      document: () => form.document(),
      ended(isSaved) {
        const unsavedBefore = unsavedAtTheStart.shift() ?? 0;
        if (isSaved) {
          unsavedRows.saved(unsavedBefore);
          return;
        }
        const document = form.document();
        if (!document) return;
        const takenBack = latestTakeBack.current(unsavedRows.takeNewestFirst());
        const tellNotSavedOnceTakenBack = async () => {
          await Promise.allSettled([takenBack]);
          form.tell({ ...document, type: VE_DOCUMENT_NOT_SAVED_TYPE });
        };
        void tellNotSavedOnceTakenBack();
      },
      started() {
        unsavedAtTheStart.push(unsavedRows.count());
      },
    });
  }, [form, unsavedRows]);
}
