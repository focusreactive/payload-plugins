"use client";

import type { PageTemplatesClientConfig } from "../../pageTemplates/types";
import { usePresetsConfig } from "../usePresetsConfig";

export function usePageTemplatesConfig(): PageTemplatesClientConfig | undefined {
  return usePresetsConfig().pageTemplates;
}
