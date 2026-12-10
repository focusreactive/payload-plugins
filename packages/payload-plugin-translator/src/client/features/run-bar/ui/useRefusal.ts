import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { type DocumentAddress, translationKeys } from "../../../entities/translation/index.js";
import type { ReadStamp } from "./useRefusal.types.js";

type Anchor = { error: Error | null; key: string; cleared: boolean };

type RefusalQuestion = {
  error: Error | null;
  key: string;
  document: DocumentAddress;
  read: ReadStamp;
};

export function useRefusal({ error, key, document, read }: RefusalQuestion): Error | null {
  const queryClient = useQueryClient();
  const [anchor, setAnchor] = useState<Anchor>({ error: null, key, cleared: false });
  const cached = queryClient.getQueryState(
    document.kind === "global"
      ? translationKeys.globalDocument(document.global)
      : translationKeys.document(document.collection, document.id)
  );
  const readHeld =
    !cached ||
    (cached.fetchStatus !== "fetching" &&
      cached.dataUpdatedAt === read.dataUpdatedAt &&
      cached.errorUpdatedAt === read.errorUpdatedAt);

  if (error !== anchor.error) {
    if (!readHeld) return null;
    setAnchor({ error, key, cleared: false });
    return error;
  }
  if (error === null || anchor.cleared) return null;
  if (anchor.key === key) return error;
  setAnchor({ ...anchor, cleared: true });
  return null;
}
