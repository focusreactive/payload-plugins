import { toast, useDocumentInfo, useForm, useFormModified } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { useAdminApiUrl } from "../useAdminApiUrl.js";
import { storedDocumentOf } from "../writtenDocuments.js";
import { timeOf, watchWrittenElsewhere } from "./writtenElsewhere.js";

export const CHANGED_ELSEWHERE_WARNING =
  "This document was changed in another window. Reload the page to see those changes: saving here would undo them.";

export const EDITS_DROPPED_NOTICE =
  "This document was changed in another window and now shows those changes. Type your last edit again.";

export function useWrittenElsewhere(form: OpenDocumentForm): void {
  const apiUrl = useAdminApiUrl();
  const { savedDocumentData, updateSavedDocumentData } = useDocumentInfo();
  const { reset } = useForm();
  const isModified = useFormModified();
  const latest = useRef({ isModified, reset, savedDocumentData, updateSavedDocumentData });

  useEffect(() => {
    latest.current = { isModified, reset, savedDocumentData, updateSavedDocumentData };
  });

  useEffect(
    () =>
      watchWrittenElsewhere(
        window,
        {
          document: () => form.document(),
          isModified: () => latest.current.isModified,
          isSaving: () => form.isSaving(),
          async reload(stored) {
            await latest.current.reset(stored);
            latest.current.updateSavedDocumentData(stored);
          },
          savedAt: () => timeOf(latest.current.savedDocumentData),
          tellEditsDropped: () => toast.info(EDITS_DROPPED_NOTICE),
          warn: () => toast.warning(CHANGED_ELSEWHERE_WARNING, { duration: Infinity }),
        },
        (document) => storedDocumentOf(apiUrl, document, fetch)
      ),
    [apiUrl, form]
  );
}
