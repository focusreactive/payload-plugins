import type { LocaleRow } from "../../../entities/translation/index.js";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index.js";
import type { Abilities } from "../../../../types/wire/TranslateKitConfig.js";

type MenuOf = {
  row: LocaleRow;
  abilities: Abilities;
  keep: () => void;
};

export function menuItemsOf({ row, abilities, keep }: MenuOf): MenuItem[] {
  const keepChangesSomething = row.kind === "behind" && row.drift.changed > 0;
  if (!abilities.staleness || !keepChangesSomething) return [];
  return [{ label: "Keep the current translation", reason: null, onSelect: keep }];
}
