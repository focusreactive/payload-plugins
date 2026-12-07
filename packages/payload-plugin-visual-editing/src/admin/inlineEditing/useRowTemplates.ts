import { useConfig } from "@payloadcms/ui";
import { useMemo } from "react";

import type { VeBlockTemplateData } from "../../shared/protocol.js";
import type { PreparedRowState, RowTemplates } from "./rowOperation.js";

import { createPreparedRows } from "./preparedRows.js";

import { jsonOf } from "../../shared/endpointAnswer.js";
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
