import { useMemo } from "react";

import { type VeBlockTemplateData, VE_BLOCK_TEMPLATE_PATH } from "../../shared/protocol";
import type { PreparedRowState, RowTemplates } from "./rowOperation";

import { createPreparedRows } from "./preparedRows";

import { jsonOf } from "../../shared/endpointAnswer";
import { isPlainObject } from "../../shared/plainObject";
import { useAdminApiUrl } from "../useAdminApiUrl";
import { useRowStateBuilder } from "./useRowStateBuilder";

export const readTemplateData = (answer: unknown): VeBlockTemplateData | null => {
  const template = isPlainObject(answer) ? answer.template : null;
  if (!isPlainObject(template) || !isPlainObject(template.data)) return null;
  const { blockType, data, id } = template;
  return typeof id === "string" && typeof blockType === "string" ? { blockType, data, id } : null;
};

export function useRowTemplates(): RowTemplates {
  const { stateOf } = useRowStateBuilder();
  const apiUrl = useAdminApiUrl();
  const prepared = useMemo(() => createPreparedRows<PreparedRowState>(), [stateOf]);

  return useMemo(
    (): RowTemplates => ({
      async dataOf(field, templateId, signal) {
        // security-allow server-fetch: a browser call from the admin to this Payload API, not a server request
        const response = await window.fetch(`${apiUrl}${VE_BLOCK_TEMPLATE_PATH}`, {
          body: JSON.stringify({ ...field, templateId }),
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          method: "POST",
          signal,
        });
        return response.ok ? readTemplateData(await jsonOf(response)) : null;
      },
      stateOf,
      prepared,
    }),
    [apiUrl, prepared, stateOf]
  );
}
