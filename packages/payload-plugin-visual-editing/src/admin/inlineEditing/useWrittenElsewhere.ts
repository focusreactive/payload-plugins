import { toast, useDocumentInfo, useForm, useFormModified } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { useAdminApiUrl } from "../useAdminApiUrl.js";
import { storedDocumentOf } from "../writtenDocuments.js";
import { watchWrittenElsewhere } from "./writtenElsewhere.js";

export const CHANGED_ELSEWHERE_WARNING =
  "This document was changed in another window. Reload the page to see those changes: saving here would undo them.";

export const EDITS_DROPPED_NOTICE =
  "This document was changed in another window and now shows those changes. Type your last edit again.";

export function useWrittenElsewhere(form: OpenDocumentForm): void {
  const apiUrl = useAdminApiUrl();
  const { lastUpdateTime, setLastUpdateTime } = useDocumentInfo();
  const { reset } = useForm();
  const isModified = useFormModified();
  const latest = useRef({ isModified, lastUpdateTime, reset, setLastUpdateTime });

  useEffect(() => {
    latest.current = { isModified, lastUpdateTime, reset, setLastUpdateTime };
  });

  useEffect(
    () =>
      watchWrittenElsewhere(
        window,
        {
          document: () => form.document(),
          isModified: () => latest.current.isModified,
          isSaving: () => form.isSaving(),
          async reload(stored, savedAt) {
            await latest.current.reset(stored);
            latest.current.setLastUpdateTime(savedAt);
          },
          savedAt: () => latest.current.lastUpdateTime,
          tellEditsDropped: () => toast.info(EDITS_DROPPED_NOTICE),
          warn: () => toast.warning(CHANGED_ELSEWHERE_WARNING, { duration: Infinity }),
        },
        (document) => storedDocumentOf(apiUrl, document, fetch)
      ),
    [apiUrl, form]
  );
}
