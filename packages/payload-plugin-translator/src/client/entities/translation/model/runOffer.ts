import type { LocaleRow } from "./localeRow";
import type { OfferAbilities } from "./RunOffer.types";

export function runOfferOf(row: LocaleRow, abilities: OfferAbilities): boolean {
  if (!abilities.translate) return false;
  switch (row.kind) {
    case "behind":
      return abilities.staleness;
    case "not-translated":
    case "written-by-hand":
    case "translated":
    case "up-to-date":
      return true;
    case "queued":
    case "translating":
    case "failed":
    case "not-started":
      return false;
  }
}
