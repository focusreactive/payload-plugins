import type { LocaleCode } from "./primitives.js";
import type { UserRights } from "./UserRights.types.js";

export type Abilities = {
  translate: boolean;
  cancel: boolean;
  runNow: boolean;
  staleness: boolean;
  translateField: boolean;
  listState: boolean;
};

export type AutoTranslateFacts = {
  source: LocaleCode;
  targets: readonly LocaleCode[];
};

export type CollectionFacts = {
  autoTranslate: AutoTranslateFacts | null;
};

export type GlobalFacts = CollectionFacts & {
  label: string;
  drafts: boolean;
};

export type TranslateKitConfig = {
  basePath: string;
  maxDocumentsPerRequest: number;
  abilities: Abilities;
  rights: UserRights;
  collections: Readonly<Record<string, CollectionFacts>>;
  globals: Readonly<Record<string, GlobalFacts>>;
};
