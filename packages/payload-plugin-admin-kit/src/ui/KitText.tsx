"use client";

import { useTranslation } from "@payloadcms/ui";

import { type KitKey, kitText } from "../translations.js";

export const useKitText = () => {
  const { t } = useTranslation();
  return (key: KitKey, vars?: Record<string, string | number>): string => kitText(t, key, vars);
};

export const KitText = ({ k, vars }: { k: KitKey; vars?: Record<string, string | number> }) => {
  const text = useKitText();
  return <>{text(k, vars)}</>;
};
