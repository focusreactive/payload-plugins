import type { Abilities } from "../../../../types/wire/TranslateKitConfig";

export type OfferAbilities = Pick<Abilities, "translate" | "staleness">;
