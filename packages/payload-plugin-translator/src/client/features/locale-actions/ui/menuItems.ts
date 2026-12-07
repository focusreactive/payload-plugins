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
  hide: () => void;
};

export function menuItemsOf({ row, abilities, sourceLabel, askRebuild, hide }: MenuOf): MenuItem[] {
  const items: MenuItem[] = [];
  if (abilities.translate && REBUILDS.has(row.kind)) {
    items.push({ label: `Rebuild from ${sourceLabel}…`, onSelect: askRebuild });
  }
  if (abilities.staleness && row.kind === "behind") {
    items.push({ label: "Hide until the source changes", onSelect: hide });
  }
  return items;
}
