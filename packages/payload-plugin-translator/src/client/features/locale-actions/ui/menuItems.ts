import type { LocaleRow } from "../../../entities/translation/index.js";
import type { MenuItem } from "../../../shared/ui/MoreMenu/index.js";
import type { Abilities } from "../../../../types/wire/TranslateKitConfig.js";

const REBUILDS: ReadonlySet<LocaleRow["kind"]> = new Set([
  "written-by-hand",
  "translated",
  "behind",
  "up-to-date",
]);

type MenuOf = {
  row: LocaleRow;
  abilities: Abilities;
  sourceLabel: string;
  askRebuild: () => void;
  keep: () => void;
};

export function menuItemsOf({ row, abilities, sourceLabel, askRebuild, keep }: MenuOf): MenuItem[] {
  const items: MenuItem[] = [];
  if (abilities.translate && REBUILDS.has(row.kind)) {
    items.push({ label: `Rebuild from ${sourceLabel}…`, onSelect: askRebuild });
  }
  const keepChangesSomething = row.kind === "behind" && row.drift.changed > 0;
  if (abilities.staleness && keepChangesSomething) {
    items.push({ label: "Keep the current translation", onSelect: keep });
  }
  return items;
}
