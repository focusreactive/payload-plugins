import { toWords } from "payload/shared";

import { resolveAutoTranslateSummary } from "../../entities/translation/model/autoTranslateSummary.server.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import type { CollectionFacts, GlobalFacts } from "../../../types/wire/TranslateKitConfig.js";

type ManagedConfig = { slug: string; custom?: Record<string, unknown> };
type ManagedGlobalConfig = ManagedConfig & { label?: unknown; versions?: unknown };

export type ManagedFacts = {
  readonly collections: Record<string, CollectionFacts>;
  readonly globals: Record<string, GlobalFacts>;
};

const labelOf = ({ slug, label }: ManagedGlobalConfig): string => {
  if (typeof label === "string") return label;
  if (typeof label === "object" && label !== null) {
    const named = Object.values(label).find((text) => typeof text === "string");
    if (typeof named === "string") return named;
  }
  return toWords(slug);
};

const keepsDrafts = ({ versions }: ManagedGlobalConfig): boolean => {
  return typeof versions === "object" && versions !== null && "drafts" in versions
    ? Boolean(versions.drafts)
    : false;
};

/**
 * Read off the registered documents, where auto-translate has already dropped locales the project
 * lacks.
 */
export function collectionFacts(
  documents: readonly (
    | { kind: "collection"; config: ManagedConfig }
    | { kind: "global"; config: ManagedGlobalConfig }
  )[],
  defaultLocale: LocaleCode | undefined
): ManagedFacts {
  const autoTranslate = (config: ManagedConfig) => {
    return defaultLocale === undefined ? null : resolveAutoTranslateSummary(config, defaultLocale);
  };
  const entries = documents.map((entry) =>
    entry.kind === "collection"
      ? ({
          kind: "collection",
          slug: entry.config.slug,
          facts: { autoTranslate: autoTranslate(entry.config) },
        } as const)
      : ({
          kind: "global",
          slug: entry.config.slug,
          facts: {
            autoTranslate: autoTranslate(entry.config),
            label: labelOf(entry.config),
            drafts: keepsDrafts(entry.config),
          },
        } as const)
  );
  return {
    collections: Object.fromEntries(
      entries.flatMap((entry) => (entry.kind === "collection" ? [[entry.slug, entry.facts]] : []))
    ),
    globals: Object.fromEntries(
      entries.flatMap((entry) => (entry.kind === "global" ? [[entry.slug, entry.facts]] : []))
    ),
  };
}
