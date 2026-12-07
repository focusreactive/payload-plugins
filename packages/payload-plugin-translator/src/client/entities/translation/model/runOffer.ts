import type { LocaleRow } from "./localeRow.js";
import type { OfferAbilities, RunOffer } from "./RunOffer.types.js";

const NONE: RunOffer = { kind: "none" };

export function runOfferOf(row: LocaleRow, abilities: OfferAbilities): RunOffer {
  if (!abilities.translate) return NONE;
  switch (row.kind) {
    case "behind":
      return abilities.staleness
        ? { kind: "offered", defaultTicked: true, defaultScope: "behind" }
        : NONE;
    case "not-translated":
      return { kind: "offered", defaultTicked: true, defaultScope: "whole" };
    case "written-by-hand":
    case "translated":
    case "up-to-date":
      return { kind: "offered", defaultTicked: false, defaultScope: "whole" };
    case "queued":
    case "translating":
    case "failed":
    case "not-started":
      return NONE;
  }
}
