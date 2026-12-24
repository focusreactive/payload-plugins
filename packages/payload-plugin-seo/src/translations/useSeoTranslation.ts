"use client";

import { useTranslation } from "@payloadcms/ui";
import {
  createTranslator,
  FALLBACK_LANGUAGE,
  TRANSLATION_NAMESPACE,
  type Messages,
  type Translate,
} from "./translate";

export function useSeoTranslation(): { t: Translate; language: string } {
  const { i18n } = useTranslation();
  const language = i18n?.language ?? FALLBACK_LANGUAGE;
  const messages = (i18n?.translations as Record<string, unknown> | undefined)?.[
    TRANSLATION_NAMESPACE
  ] as Messages | undefined;

  const t = createTranslator(language, messages);

  return { t, language };
}
