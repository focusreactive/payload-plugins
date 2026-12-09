import type { Abilities } from "../../../../types/wire/TranslateKitConfig.js";

export type OfferAbilities = Pick<Abilities, "translate" | "staleness">;
