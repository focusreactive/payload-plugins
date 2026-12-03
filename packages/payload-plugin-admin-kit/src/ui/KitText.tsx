"use client";

import { useTranslation } from "@payloadcms/ui";

import { NAMESPACE } from "../constants.js";
import type { KitKey } from "../translations.js";

export const useKitText = () => {
  const { t } = useTranslation();
  return (key: KitKey, vars?: Record<string, string | number>): string =>
    t(`${NAMESPACE}:${key}` as never, vars as never);
};

export const KitText = ({ k, vars }: { k: KitKey; vars?: Record<string, string | number> }) => {
  const text = useKitText();
  return <>{text(k, vars)}</>;
};
