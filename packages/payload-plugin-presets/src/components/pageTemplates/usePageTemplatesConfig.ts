"use client";

import { useConfig } from "@payloadcms/ui";

import type { PageTemplatesClientConfig } from "../../pageTemplates/types";

export function usePageTemplatesConfig(): PageTemplatesClientConfig | undefined {
  const { config } = useConfig();
  const custom = config.admin?.custom as
    | { presetsPlugin?: { pageTemplates?: PageTemplatesClientConfig } }
    | undefined;
  return custom?.presetsPlugin?.pageTemplates;
}
