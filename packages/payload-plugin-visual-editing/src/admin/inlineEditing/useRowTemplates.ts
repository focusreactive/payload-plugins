import { useConfig } from "@payloadcms/ui";
import { useMemo } from "react";

import type { VeBlockTemplateData } from "../../shared/protocol.js";
import type { RowTemplates } from "./rowOperation.js";

import { directEndpointCaller } from "../../shared/endpointCaller.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_BLOCK_TEMPLATE_PATH } from "../../shared/protocol.js";
import { useRowStateBuilder } from "./useRowStateBuilder.js";

export const readTemplateData = (answer: unknown): VeBlockTemplateData | null => {
  const template = isPlainObject(answer) ? answer.template : null;
  if (!isPlainObject(template) || !isPlainObject(template.data)) return null;
  const { blockType, data, id } = template;
  return typeof id === "string" && typeof blockType === "string" ? { blockType, data, id } : null;
};

export function useRowTemplates(): RowTemplates {
  const { config } = useConfig();
  const { stateOf } = useRowStateBuilder();
  const apiUrl = `${config.serverURL}${config.routes.api}`;

  return useMemo(
    (): RowTemplates => ({
      async dataOf(field, templateId) {
        const caller = directEndpointCaller(() => apiUrl, window);
        const { answer, ok } = await caller.post(VE_BLOCK_TEMPLATE_PATH, { ...field, templateId });
        return ok ? readTemplateData(answer) : null;
      },
      stateOf,
    }),
    [apiUrl, stateOf]
  );
}
