import type { Guard, PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { DocTarget } from "../../keyphrases/docTarget";
import type { SeoCapability } from "../../types/config";

export interface DocRef extends DocTarget {
  locale: string;
}

export interface KeyphraseScope {
  collections: string[];
  locales: readonly string[];
}

export interface KeyphraseRow {
  id: string | number;
  docCollection: string;
  docId: string;
  locale: string;
  keyphrases: unknown;
}

export type SeoGuard = Guard<SeoCapability>;

export type SystemFor = PanelHandlerArgs<unknown>["system"];
