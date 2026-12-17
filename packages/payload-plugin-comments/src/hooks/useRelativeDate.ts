"use client";

import { useTranslation } from "@payloadcms/ui";
import { formatRelativeDate } from "../utils/general/formatRelativeDate";
import { useCurrentMinute } from "./useCurrentMinute";

export function useRelativeDate(iso: string) {
  const { i18n } = useTranslation();
  const now = useCurrentMinute();

  return now === null ? null : formatRelativeDate(iso, i18n.language, now);
}
