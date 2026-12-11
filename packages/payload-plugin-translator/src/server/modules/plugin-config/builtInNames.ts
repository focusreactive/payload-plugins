export const TRANSLATOR_NAMESPACE = "translator";

export const BUILT_IN_MODULE_NAMES = {
  documentTranslation: "translator:document-translation",
  fieldTranslation: "translator:field-translation",
  provenance: "translator:provenance",
} as const;

export const FIRST_SEGMENTS_IN_USE = [
  "cancel",
  "collection",
  "document",
  "document-state",
  "enqueue",
  "enqueue-list",
  "field",
  "global",
  "list-state",
  "run",
  "stale",
  "view-documents",
] as const;

/**
 * Frozen at 1.0: adding a name later is a breaking change, since it refuses a host module already named so.
 */
export const FIRST_SEGMENTS_HELD_BACK = [
  "abilities",
  "admin",
  "batch",
  "bulk",
  "collections",
  "config",
  "documents",
  "fields",
  "glossary",
  "health",
  "job",
  "jobs",
  "locale",
  "locales",
  "provenance",
  "publish",
  "queue",
  "retry",
  "review",
  "runs",
  "settings",
  "state",
  "status",
  "translate",
  "translation",
  "translations",
  "usage",
  "webhook",
  "webhooks",
] as const;

export const RESERVED_MODULE_NAMES: readonly string[] = [
  ...FIRST_SEGMENTS_IN_USE,
  ...FIRST_SEGMENTS_HELD_BACK,
  TRANSLATOR_NAMESPACE,
];
