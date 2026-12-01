import type { FormState } from "payload";

import { useDocumentInfo, useServerFunctions } from "@payloadcms/ui";
import { useMemo } from "react";

import type { RowStateBuilder } from "./rowOperation.js";

type BuiltFormState = { state?: FormState | null };

const EVERY_FIELD = { fields: true } as const;

const NO_PREFERENCES = { fields: {} };

export function useRowStateBuilder(): RowStateBuilder {
  const { getFormState } = useServerFunctions();
  const { id, collectionSlug, globalSlug } = useDocumentInfo();

  return useMemo(
    (): RowStateBuilder => ({
      async stateOf(schemaPath, data, signal) {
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
          signal,
          skipValidation: true,
        } as Parameters<typeof getFormState>[0])) as BuiltFormState;
        return built.state ?? null;
      },
    }),
    [collectionSlug, getFormState, globalSlug, id]
  );
}
