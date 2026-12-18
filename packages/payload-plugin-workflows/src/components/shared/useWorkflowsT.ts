"use client";

import { useTranslation } from "@payloadcms/ui";

import { NAMESPACE } from "../../translations";
import type { T } from "./format";

/** `t` for the plugin's own strings, plus the admin language for dates. */
export const useWorkflowsT = (): { t: T; language: string } => {
  const { t: translate, i18n } = useTranslation();
  const t: T = (key, vars) => translate(`${NAMESPACE}:${key}` as never, vars as never);
  return { t, language: i18n.language };
};
