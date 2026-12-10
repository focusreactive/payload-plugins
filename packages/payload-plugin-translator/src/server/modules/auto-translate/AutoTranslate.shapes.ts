import type { ConfigModifier } from "../../../types/ConfigModifier.js";
import type {
  ManagedDocument,
  ManagedDocuments,
} from "../../shared/payload/ManagedDocuments.types.js";

/**
 * The slice of a Payload collection or global that auto-translate's config-time wiring reads and
 * mutates. A hook is typed by what it is given, which only its own injector knows.
 */
export type AutoTranslateManagedEntry = {
  slug: string;
  hooks?: { afterChange?: ((args: never) => unknown)[] };
  custom?: Record<string, unknown>;
};

export type AutoTranslateManagedConfig = {
  collections?: AutoTranslateManagedEntry[];
  globals?: AutoTranslateManagedEntry[];
};

export type AutoTranslateModule = {
  configure(managed: ManagedDocuments): ConfigModifier;
};

/**
 * One document that opted into auto-translate: `key` is the one its policy and its run rows go under.
 */
export type AutoTranslateDocument = {
  key: string;
  kind: ManagedDocument["kind"];
  slug: string;
  rule: Record<string, unknown> | null;
};
