"use client";

import { payloadMediaApi } from "../../shared/mediaApi.js";
import { answerMediaLibraryRequest } from "./mediaLibraryRequest.js";
import { mediaLibraryRequestOf } from "./pageMessages.js";
import { useAdminApiUrl } from "../useAdminApiUrl.js";
import { useOpenDocumentForm } from "./useOpenDocumentForm.js";

export function MediaLibraryReceiver({ excludeFieldNames }: { excludeFieldNames?: string[] }) {
  const apiUrl = useAdminApiUrl();

  useOpenDocumentForm(excludeFieldNames, (message, document, form) => {
    const request = mediaLibraryRequestOf(message, document);
    if (!request) return;
    void answerMediaLibraryRequest(
      request,
      form,
      payloadMediaApi(() => apiUrl)
    );
  });

  return null;
}
