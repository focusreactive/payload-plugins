"use client";

import { payloadMediaApi } from "../../shared/mediaApi";
import { answerMediaLibraryRequest } from "./mediaLibraryRequest";
import { mediaLibraryRequestOf } from "./pageMessages";
import { useAdminApiUrl } from "../useAdminApiUrl";
import { useOpenDocumentForm } from "./useOpenDocumentForm";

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
