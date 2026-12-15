import type { ListAnswers, ListPolicy } from "../../../core/domain/row-pairing/index";
import type { TranslationFilter } from "../../../core/domain/selection/index";
import type { LocaleCode } from "../../../types/wire/primitives";

export type LocaleScope = {
  readonly filters: readonly TranslationFilter[];
  readonly lists: ListPolicy;
};

export type AskedOfOneLocale = {
  readonly filters?: readonly TranslationFilter[];
  readonly unlinked_list_answers?: ListAnswers;
};

export type ScopesAsked = {
  readonly targets: readonly LocaleCode[];
  readonly shared: LocaleScope;
  readonly perLocale: Readonly<Record<LocaleCode, AskedOfOneLocale>> | undefined;
};
