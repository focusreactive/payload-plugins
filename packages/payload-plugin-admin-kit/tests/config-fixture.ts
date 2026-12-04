import {
  type CollectionConfig,
  type DatabaseAdapterObj,
  type PayloadRequest,
  sanitizeConfig,
  type SanitizedConfig,
} from "payload";

import type { AdminKitOptions } from "../src/types.js";

// sanitizeConfig never touches the adapter; only getPayload's init does.
const noDatabase = {} as DatabaseAdapterObj;

export const sanitizedConfig = (
  collections: CollectionConfig[],
  options: AdminKitOptions = {}
): Promise<SanitizedConfig> =>
  sanitizeConfig({
    secret: "admin-kit-config-fixture",
    db: noDatabase,
    collections,
    custom: { adminKit: options },
  });

export const sanitizedReq = (
  config: SanitizedConfig,
  user: Record<string, unknown> = { id: 1, collection: "users", role: "editor" }
) =>
  ({
    user,
    i18n: {
      language: "en",
      fallbackLanguage: "en",
      t: (key: string) => key,
    },
    payload: { config },
  }) as unknown as PayloadRequest;
