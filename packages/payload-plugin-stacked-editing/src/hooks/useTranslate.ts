"use client";

import { useTranslation } from "@payloadcms/ui";

import { createTranslate, type Translate } from "../lib/labels";

export const useTranslate = (): Translate => {
  const { i18n, t } = useTranslation();
  return createTranslate({
    fallbackLanguage: i18n.fallbackLanguage,
    language: i18n.language,
    t: t as (key: string) => string,
  });
};
