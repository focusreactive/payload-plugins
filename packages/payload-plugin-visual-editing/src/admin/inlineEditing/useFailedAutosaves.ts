import { useDocumentInfo, useFormBackgroundProcessing, useFormModified } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { VE_DOCUMENT_NOT_SAVED_TYPE } from "../../shared/protocol.js";

export function useFailedAutosaves(form: OpenDocumentForm): void {
  const isAutosaving = useFormBackgroundProcessing();
  const isModified = useFormModified();
  const { lastUpdateTime } = useDocumentInfo();
  const savedBeforeTheAutosave = useRef<number | null>(null);

  useEffect(() => {
    if (isAutosaving) {
      savedBeforeTheAutosave.current ??= lastUpdateTime;
      return;
    }
    const savedBefore = savedBeforeTheAutosave.current;
    savedBeforeTheAutosave.current = null;
    const document = form.document();
    const isNothingSaved = savedBefore !== null && lastUpdateTime === savedBefore;
    if (!document || !isModified || !isNothingSaved) return;
    form.tell({ ...document, type: VE_DOCUMENT_NOT_SAVED_TYPE });
  }, [form, isAutosaving, isModified, lastUpdateTime]);
}
