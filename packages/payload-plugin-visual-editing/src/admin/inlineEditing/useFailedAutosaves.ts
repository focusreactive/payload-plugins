import { useDocumentInfo, useFormBackgroundProcessing, useFormModified } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { UnsavedRowOperation, UnsavedRowOperations } from "./unsavedRowOperations.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { VE_DOCUMENT_NOT_SAVED_TYPE } from "../../shared/protocol.js";

type TakeBack = (operations: readonly UnsavedRowOperation[]) => Promise<void>;

type AutosaveStart = { savedAt: number; unsavedRows: number };

export function useFailedAutosaves(
  form: OpenDocumentForm,
  unsavedRows: UnsavedRowOperations,
  takeBack: TakeBack
): void {
  const isAutosaving = useFormBackgroundProcessing();
  const isModified = useFormModified();
  const { lastUpdateTime } = useDocumentInfo();
  const autosaveStart = useRef<AutosaveStart | null>(null);

  useEffect(() => {
    if (isAutosaving) {
      autosaveStart.current ??= { savedAt: lastUpdateTime, unsavedRows: unsavedRows.count() };
      return;
    }
    const started = autosaveStart.current;
    autosaveStart.current = null;
    if (started === null) return;
    if (lastUpdateTime !== started.savedAt) {
      unsavedRows.saved(started.unsavedRows);
      return;
    }
    const document = form.document();
    if (!document || !isModified) return;
    const tellNotSaved = () => form.tell({ ...document, type: VE_DOCUMENT_NOT_SAVED_TYPE });
    void takeBack(unsavedRows.takeNewestFirst()).then(tellNotSaved, tellNotSaved);
  }, [form, isAutosaving, isModified, lastUpdateTime, takeBack, unsavedRows]);
}
