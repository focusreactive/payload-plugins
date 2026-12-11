import type { LocaleCode } from "../../../types/wire/primitives.js";

import type { LocaleScope, ScopesAsked } from "./ScopesByLocale.types.js";

export const scopesByLocale = ({
  targets,
  shared,
  perLocale,
}: ScopesAsked): ReadonlyMap<LocaleCode, LocaleScope> => {
  return new Map(
    targets.map((locale): [LocaleCode, LocaleScope] => {
      if (perLocale === undefined) return [locale, shared];
      const own = perLocale[locale];
      return [
        locale,
        {
          filters: own?.filters ?? [],
          lists: { ...shared.lists, answers: own?.unlinked_list_answers ?? {} },
        },
      ];
    })
  );
};
