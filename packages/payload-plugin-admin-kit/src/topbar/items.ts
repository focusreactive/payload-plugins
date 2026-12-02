import { getTranslation, type I18nClient } from "@payloadcms/translations";
import type { SanitizedConfig, SanitizedPermissions } from "payload";

import { allowedFor } from "../roles.js";
import type { CreateEntry, CreateItem } from "../types.js";

export const createItems = ({
  config,
  permissions,
  roles,
  i18n,
  entries,
}: {
  config: Pick<SanitizedConfig, "collections">;
  permissions: SanitizedPermissions | undefined;
  roles: string[];
  i18n: I18nClient;
  entries: CreateEntry[];
}): CreateItem[] =>
  entries.flatMap((entry) => {
    const {
      collection: slug,
      label,
      roles: allowed,
    } = typeof entry === "string"
      ? { collection: entry, label: undefined, roles: undefined }
      : entry;
    const collection = config.collections.find((candidate) => candidate.slug === slug);
    if (!(collection && permissions?.collections?.[slug]?.create && allowedFor(allowed, roles))) {
      return [];
    }
    return [{ slug, label: getTranslation(label ?? collection.labels.singular, i18n) as string }];
  });
