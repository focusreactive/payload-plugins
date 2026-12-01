import type { FormState } from "payload";

import { useConfig, useDocumentInfo, useServerFunctions } from "@payloadcms/ui";
import { useMemo } from "react";

import type { VeBlockTemplateData } from "../../shared/protocol.js";
import type { RowTemplates } from "./rowOperation.js";

import { directEndpointCaller } from "../../shared/endpointCaller.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_BLOCK_TEMPLATE_PATH } from "../../shared/protocol.js";

type BuiltFormState = { state?: FormState | null };

const EVERY_FIELD = { fields: true } as const;

const NO_PREFERENCES = { fields: {} };

export const readTemplateData = (answer: unknown): VeBlockTemplateData | null => {
  const template = isPlainObject(answer) ? answer.template : null;
  if (!isPlainObject(template) || !isPlainObject(template.data)) return null;
  const { blockType, data, id } = template;
  return typeof id === "string" && typeof blockType === "string" ? { blockType, data, id } : null;
};

export function useRowTemplates(): RowTemplates {
  const { config } = useConfig();
  const { getFormState } = useServerFunctions();
  const { id, collectionSlug, globalSlug } = useDocumentInfo();
  const apiUrl = `${config.serverURL}${config.routes.api}`;

  return useMemo(
    (): RowTemplates => ({
      async dataOf(field, templateId) {
        const caller = directEndpointCaller(() => apiUrl, window);
        const { answer, ok } = await caller.post(VE_BLOCK_TEMPLATE_PATH, { ...field, templateId });
        return ok ? readTemplateData(answer) : null;
      },
      async stateOf(schemaPath, data) {
        const built = (await getFormState({
          collectionSlug,
          data,
          docPermissions: EVERY_FIELD,
          docPreferences: NO_PREFERENCES,
          globalSlug,
          id,
          initialBlockData: data,
          mockRSCs: true,
          operation: "update",
          renderAllFields: false,
          schemaPath,
          skipValidation: true,
        } as Parameters<typeof getFormState>[0])) as BuiltFormState;
        return built.state ?? null;
      },
    }),
    [apiUrl, collectionSlug, getFormState, globalSlug, id]
  );
}
